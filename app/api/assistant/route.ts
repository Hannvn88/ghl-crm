// app/api/assistant/route.ts
// Chat endpoint for the AI assistant. It runs a function-calling loop
// against Groq (OpenAI-compatible API, model llama-3.3-70b-versatile):
// the model can call CRM "tools" (create contact, book appointment, etc.),
// we execute the matching Supabase operation, feed the result back, and
// let the model reply with a natural confirmation.
//
// SECURITY / AUTH:
//   - Only logged-in users can use it: we resolve the caller from the
//     Supabase session cookie and 401 if there's none. Anonymous demo
//     visitors (no session) are rejected.
//   - Every CRM operation runs through the per-request SERVER client
//     (createSupabaseServer) -- i.e. AS THE LOGGED-IN USER -- so RLS
//     applies exactly as it would in the UI. We deliberately never use the
//     service-role admin client here; the assistant can't do anything the
//     user couldn't do themselves.
//   - GROQ_API_KEY is a server-only env var (no NEXT_PUBLIC_ prefix), so it
//     never reaches the browser.
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServer } from '@/lib/supabase/server';
import { executeWorkflowAction, runTriggeredWorkflows } from '@/lib/workflows';

export const dynamic = 'force-dynamic';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile';
// Cap the tool-call loop so a confused model can't run forever.
const MAX_TURNS = 5;

// ---------------------------------------------------------------------------
// Tool definitions (OpenAI function-calling schema)
// ---------------------------------------------------------------------------
const tools = [
  {
    type: 'function',
    function: {
      name: 'create_contact',
      description: 'Create a new contact in the CRM.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: "Contact's full name" },
          email: { type: 'string' },
          phone: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'book_appointment',
      description: 'Book an appointment with a contact.',
      parameters: {
        type: 'object',
        properties: {
          contact_id: { type: 'string', description: 'Contact id if known' },
          contact_name: { type: 'string', description: 'Contact name if id unknown' },
          date: { type: 'string', description: 'Date as YYYY-MM-DD (resolve relative dates yourself)' },
          time: { type: 'string', description: 'Start time as 24-hour HH:MM' },
        },
        required: ['date', 'time'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_tag',
      description: 'Add a tag to a contact (creates the tag if it does not exist).',
      parameters: {
        type: 'object',
        properties: {
          contact_id: { type: 'string' },
          contact_name: { type: 'string' },
          tag_name: { type: 'string' },
        },
        required: ['tag_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'move_deal_stage',
      description: "Move a contact's deal to a different pipeline stage.",
      parameters: {
        type: 'object',
        properties: {
          contact_id: { type: 'string' },
          contact_name: { type: 'string' },
          stage_name: { type: 'string', description: 'Exact pipeline stage name' },
        },
        required: ['stage_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_workflow',
      description: 'Create a single-step automation workflow.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          trigger_type: {
            type: 'string',
            enum: [
              'tag_added',
              'stage_changed',
              'form_submitted',
              'appointment_booked',
              'appointment_no_show',
            ],
          },
          action_type: { type: 'string', enum: ['add_tag', 'move_stage', 'send_message'] },
          action_value: {
            type: 'string',
            description: 'Tag name / stage name, or message text for send_message',
          },
          delay_hours: { type: 'number', description: 'Hours to wait before the action (0 = immediate)' },
        },
        required: ['name', 'trigger_type', 'action_type'],
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Contact resolution (handles the "which Sarah?" ambiguity)
// ---------------------------------------------------------------------------
// Returns the single matching contact, or a guidance string telling the
// model to ask a clarifying question / that nothing matched. The model
// then asks the user rather than guessing.
type ResolveResult =
  | { contact: { id: string; first_name: string; last_name: string } }
  | { guidance: string };

async function resolveContact(
  db: SupabaseClient,
  args: { contact_id?: string; contact_name?: string }
): Promise<ResolveResult> {
  if (args.contact_id) {
    const { data } = await db
      .from('contacts')
      .select('id, first_name, last_name')
      .eq('id', args.contact_id)
      .maybeSingle();
    if (data) return { contact: data };
    return { guidance: 'No contact exists with that id.' };
  }

  const name = (args.contact_name ?? '').trim().toLowerCase();
  if (name === '') return { guidance: 'No contact was specified. Ask the user which contact.' };

  // Fetch and match in JS (fine at CRM scale) -- matches full name or any
  // name part containing the query.
  const { data } = await db.from('contacts').select('id, first_name, last_name');
  const matches = (data ?? []).filter((c) => {
    const full = `${c.first_name} ${c.last_name}`.toLowerCase();
    return (
      full.includes(name) ||
      c.first_name.toLowerCase().includes(name) ||
      c.last_name.toLowerCase().includes(name)
    );
  });

  if (matches.length === 0) return { guidance: `No contact found matching "${args.contact_name}".` };
  if (matches.length > 1) {
    const names = matches.map((m) => `${m.first_name} ${m.last_name}`).join(', ');
    return {
      guidance: `Multiple contacts match "${args.contact_name}": ${names}. Ask the user which one they mean.`,
    };
  }
  return { contact: matches[0] };
}

// ---------------------------------------------------------------------------
// Tool execution -- returns a plain-text result the model uses to reply.
// Everything here runs as the logged-in user (RLS applies).
// ---------------------------------------------------------------------------
async function executeTool(
  db: SupabaseClient,
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  try {
    if (name === 'create_contact') {
      const full = String(args.name ?? '').trim();
      if (!full) return 'A name is required to create a contact.';
      const [first, ...rest] = full.split(' ');
      // Return the new row's id so the model can chain follow-up actions
      // (e.g. add_tag) on THIS contact by contact_id, instead of trying to
      // look the name up again.
      const { data, error } = await db
        .from('contacts')
        .insert({
          first_name: first,
          last_name: rest.join(' '),
          email: String(args.email ?? ''),
          phone: String(args.phone ?? ''),
        })
        .select('id')
        .single();
      if (error || !data) return `Could not create the contact: ${error?.message ?? 'unknown error'}`;
      return `Created contact "${full}" (id: ${data.id}). Use this id as contact_id for any follow-up actions on this contact.`;
    }

    if (name === 'book_appointment') {
      const r = await resolveContact(db, args);
      if ('guidance' in r) return r.guidance;
      // The model passes structured date (YYYY-MM-DD) + time (HH:MM); we
      // just combine them. Default a 1-hour duration.
      const start = new Date(`${args.date}T${args.time}:00`);
      if (isNaN(start.getTime())) return 'That date/time was invalid. Ask the user to clarify.';
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const { error } = await db.from('appointments').insert({
        contact_id: r.contact.id,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        status: 'booked',
      });
      if (error) return `Could not book the appointment: ${error.message}`;
      // Fire appointment_booked workflows, same as the UI does.
      await runTriggeredWorkflows(db, 'appointment_booked', r.contact.id);
      return `Booked an appointment with ${r.contact.first_name} ${r.contact.last_name} on ${start.toLocaleString()}.`;
    }

    if (name === 'add_tag') {
      const r = await resolveContact(db, args);
      if ('guidance' in r) return r.guidance;
      // Reuse the shared action executor so tag resolve/create + activity
      // logging behave exactly like a workflow's add_tag.
      await executeWorkflowAction(db, r.contact.id, { type: 'add_tag', value: String(args.tag_name) }, null);
      return `Tagged ${r.contact.first_name} ${r.contact.last_name} with "${args.tag_name}".`;
    }

    if (name === 'move_deal_stage') {
      const r = await resolveContact(db, args);
      if ('guidance' in r) return r.guidance;
      await executeWorkflowAction(
        db,
        r.contact.id,
        { type: 'move_stage', value: String(args.stage_name) },
        null
      );
      return `Moved ${r.contact.first_name} ${r.contact.last_name}'s deal to "${args.stage_name}".`;
    }

    if (name === 'create_workflow') {
      const actionType = String(args.action_type);
      const value = String(args.action_value ?? '');
      if (actionType !== 'send_message' && !value) {
        return 'That action needs a value (tag name or stage name). Ask the user for it.';
      }
      const action =
        actionType === 'send_message'
          ? { type: 'send_message', channel: 'sms', message: value }
          : { type: actionType, value };
      const delay = Number(args.delay_hours) || 0;
      const { data: wf, error } = await db
        .from('workflows')
        .insert({
          name: String(args.name),
          trigger_type: String(args.trigger_type),
          trigger_config: {},
          actions: [action],
          is_active: true,
          delay_hours: null,
        })
        .select('id')
        .single();
      if (error || !wf) return `Could not create the workflow: ${error?.message ?? 'unknown error'}`;
      // One-step chain.
      await db
        .from('workflow_steps')
        .insert({ workflow_id: wf.id, step_order: 0, action, delay_hours: delay });
      return `Created workflow "${args.name}".`;
    }

    return `Unknown tool: ${name}`;
  } catch (err) {
    console.error(`Tool ${name} failed:`, err);
    return `The "${name}" action failed: ${err instanceof Error ? err.message : 'unknown error'}`;
  }
}

// Minimal shape of a Groq/OpenAI chat message we pass around.
interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

async function callGroq(apiKey: string, messages: ChatMessage[]) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools,
      tool_choice: 'auto',
      temperature: 0.2,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Groq API error ${res.status}: ${text}`);
  }
  return res.json();
}

export async function POST(request: Request) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'The assistant is not configured (missing GROQ_API_KEY).' },
      { status: 503 }
    );
  }

  // Auth: must be a logged-in user.
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'You must be logged in to use the assistant.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const history: ChatMessage[] = Array.isArray(body?.messages) ? body.messages : [];

  // System prompt: the rules the model must follow when deciding whether to
  // call a tool, ask a question, or chain tools. The two worked examples at
  // the end are load-bearing -- they show (A) asking for missing info
  // instead of guessing, and (B) chaining create_contact -> add_tag by id
  // for a compound request. Today's date is included so relative dates like
  // "Friday" can be resolved.
  const today = new Date().toISOString().slice(0, 10);
  const systemPrompt: ChatMessage = {
    role: 'system',
    content: [
      `You are a helpful CRM assistant. You can create contacts, book appointments, add tags, ` +
        `move deals between pipeline stages, and create workflows using the provided tools. ` +
        `Today's date is ${today}.`,
      ``,
      `RULES:`,
      `1. NEVER invent or guess missing required information. If the user's request is missing ` +
        `something a tool requires (for example a new contact with no name given, or an add_tag ` +
        `with no tag), do NOT call any tool. Instead, ask the user a short clarifying question and ` +
        `wait for their reply.`,
      `2. Never use a placeholder value such as "John Doe", "unknown", or "example@example.com". ` +
        `If you don't have a real value the user actually provided, ask for it.`,
      `3. For a compound request about a NEW contact (e.g. "add a new contact named Alex Turner and ` +
        `tag him as hot lead"), call create_contact FIRST and, in that same turn, call NOTHING ` +
        `else -- you do not yet know the new contact's id. Wait for create_contact's result, which ` +
        `contains the real id, THEN in the next turn call the follow-up tool (e.g. add_tag) with ` +
        `that contact_id. Never pass a made-up id such as "result_of_create_contact" or "new_id" -- ` +
        `only ever use an id returned by a tool. Do NOT look the contact up by name in this case; ` +
        `it was just created and its id comes from create_contact's result.`,
      `4. Only use contact_name lookup when the user refers to a contact that ALREADY exists.`,
      `5. If a tool result says a contact is ambiguous ("multiple contacts match...") or not found, ` +
        `ask the user which contact they mean. Do not guess.`,
      `6. Resolve relative dates (e.g. "Friday") to YYYY-MM-DD yourself; pass times as 24-hour HH:MM.`,
      `7. After the action(s) succeed, confirm what you did in one short, friendly sentence. Keep ` +
        `replies concise.`,
      ``,
      `EXAMPLE A -- missing info, ask instead of calling a tool:`,
      `User: "Create a new contact."`,
      `Assistant: "Sure -- what's the contact's name?"  (no tool call)`,
      ``,
      `EXAMPLE B -- compound request on a new contact, chain create_contact then add_tag by id:`,
      `User: "Add a new contact named Alex Turner, email alex@test.com, and tag him as hot lead."`,
      `Assistant: (calls create_contact with name "Alex Turner", email "alex@test.com")`,
      `Tool result: 'Created contact "Alex Turner" (id: abc-123). Use this id...'`,
      `Assistant: (calls add_tag with contact_id "abc-123", tag_name "hot lead")`,
      `Assistant: "Added Alex Turner and tagged them as hot lead."`,
    ].join('\n'),
  };

  const messages: ChatMessage[] = [systemPrompt, ...history];

  try {
    // Function-calling loop: keep going while the model wants to call tools.
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const data = await callGroq(apiKey, messages);
      const choice = data.choices?.[0]?.message as ChatMessage | undefined;
      if (!choice) return NextResponse.json({ reply: 'Sorry, I had trouble responding.' });

      // No tool calls -> this is the final natural-language reply.
      if (!choice.tool_calls || choice.tool_calls.length === 0) {
        return NextResponse.json({ reply: choice.content ?? '' });
      }

      // Otherwise: run each requested tool and feed the results back in.
      messages.push(choice);
      for (const call of choice.tool_calls) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(call.function.arguments || '{}');
        } catch {
          // Malformed args -> tell the model so it can retry/ask.
        }
        const result = await executeTool(supabase, call.function.name, parsedArgs);
        messages.push({ role: 'tool', tool_call_id: call.id, content: result });
      }
    }
    // Hit the turn cap -- ask the model for a final summary with no tools.
    const final = await callGroq(apiKey, [
      ...messages,
      { role: 'user', content: 'Please summarize what you did in one sentence.' },
    ]);
    return NextResponse.json({ reply: final.choices?.[0]?.message?.content ?? 'Done.' });
  } catch (err) {
    console.error('Assistant error:', err);
    return NextResponse.json({ error: 'The assistant ran into an error.' }, { status: 500 });
  }
}
