// app/(app)/workflows/WorkflowsBoard.tsx
// Client component: renders the workflow list and the "New Workflow" form.
// As of Section 5 a workflow is a CHAIN of steps (each an action + a delay
// before it runs), stored in the workflow_steps table. This form lets you
// build that chain; the list shows it. Needs "use client" for the form state.
"use client";

import { useState } from 'react';
import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import type { Workflow, WorkflowAction } from '@/lib/types';
import Modal from '@/app/components/Modal';
import { useAuth } from '@/app/components/AuthProvider';
import {
  WorkflowIcon as WorkflowIconLucide,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Clock,
} from 'lucide-react';

interface WorkflowsBoardProps {
  workflows: Workflow[];
}

type ActionType = WorkflowAction['type'];

// One row of the form's step builder. Kept as strings (delayHours) so the
// input can be empty; converted to real values on save.
interface StepForm {
  actionType: ActionType;
  actionValue: string; // add_tag / move_stage
  channel: 'sms' | 'email'; // send_message
  message: string; // send_message
  delayHours: string; // wait BEFORE this step ('' or 0 = immediate)
}

const emptyStep = (): StepForm => ({
  actionType: 'add_tag',
  actionValue: '',
  channel: 'sms',
  message: '',
  delayHours: '',
});

// Turn a form step into the WorkflowAction JSON stored on the workflow.
function toAction(s: StepForm): WorkflowAction {
  return s.actionType === 'send_message'
    ? { type: 'send_message', channel: s.channel, message: s.message }
    : { type: s.actionType, value: s.actionValue };
}

// '' / 0 / negative -> 0 (immediate). Otherwise the number of hours to wait.
function parseDelay(str: string): number {
  const n = Number(str);
  return str.trim() === '' || !Number.isFinite(n) || n <= 0 ? 0 : n;
}

// One-line description of a single action.
function describeAction(a: WorkflowAction): string {
  if (a.type === 'add_tag') return `Add Tag: ${a.value}`;
  if (a.type === 'move_stage') return `Move Stage: ${a.value}`;
  const preview = a.message.length > 40 ? `${a.message.slice(0, 40)}…` : a.message;
  return `Send ${a.channel === 'sms' ? 'SMS' : 'Email'}: ${preview}`;
}

// Build the ordered list of {delay, action} lines for a workflow's chain.
// Prefers the real workflow_steps; falls back to the legacy single
// action + delay_hours for pre-Section-5 workflows that have no steps.
function describeChain(w: Workflow): { delay: number; text: string }[] {
  const steps = w.workflow_steps ?? [];
  if (steps.length > 0) {
    return [...steps]
      .sort((a, b) => a.step_order - b.step_order)
      .map((s) => ({ delay: s.delay_hours, text: describeAction(s.action) }));
  }
  // Legacy fallback.
  return (w.actions ?? []).map((a) => ({ delay: w.delay_hours ?? 0, text: describeAction(a) }));
}

export default function WorkflowsBoard({ workflows }: WorkflowsBoardProps) {
  const { canEdit } = useAuth();
  const [showForm, setShowForm] = useState(false);

  // ---------- New workflow form state ----------
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<
    | 'tag_added'
    | 'stage_changed'
    | 'form_submitted'
    | 'appointment_booked'
    | 'appointment_no_show'
  >('tag_added');
  // The chain being built. Starts with one step; the user can add more.
  const [steps, setSteps] = useState<StepForm[]>([emptyStep()]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const updateStep = (i: number, patch: Partial<StepForm>) =>
    setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  const addStep = () => setSteps((prev) => [...prev, emptyStep()]);
  const removeStep = (i: number) =>
    setSteps((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev));

  const resetForm = () => {
    setName('');
    setTriggerType('tag_added');
    setSteps([emptyStep()]);
    setErrorMsg('');
  };

  // Valid when named and every step has its required value.
  const canSave =
    name.trim() !== '' &&
    steps.every((s) =>
      s.actionType === 'send_message' ? s.message.trim() !== '' : s.actionValue.trim() !== ''
    );

  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMsg('');

    const actions = steps.map(toAction);

    // 1) Insert the workflow row. actions holds every step's action (for
    //    display + backward-compat readers); delay_hours is null because
    //    per-step delays now live on workflow_steps.
    const { data: created, error: wfError } = await supabase
      .from('workflows')
      .insert({
        name,
        trigger_type: triggerType,
        trigger_config: {},
        actions,
        is_active: true,
        delay_hours: null,
      })
      .select('id')
      .single();

    if (wfError || !created) {
      console.error('Failed to create workflow:', wfError);
      setErrorMsg('Failed to create workflow.');
      setSubmitting(false);
      return;
    }

    // 2) Insert the chain steps in one batch.
    const stepRows = steps.map((s, i) => ({
      workflow_id: created.id,
      step_order: i,
      action: toAction(s),
      delay_hours: parseDelay(s.delayHours),
    }));
    const { error: stepsError } = await supabase.from('workflow_steps').insert(stepRows);

    if (stepsError) {
      console.error('Failed to create workflow steps:', stepsError);
      setErrorMsg('Workflow created but its steps failed to save.');
      setSubmitting(false);
      return;
    }

    setShowForm(false);
    resetForm();
    window.location.reload();
    setSubmitting(false);
  };

  return (
    <div className="mx-auto max-w-[1160px] px-6 sm:px-10 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">
            Workflows
          </h1>
          <p className="text-sm text-black/50 mt-1">
            Multi-step automations that run when a trigger fires, or when you run them manually.
          </p>
        </div>
        {canEdit && (
          <button
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85 self-start sm:self-auto"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
          >
            New Workflow
          </button>
        )}
      </div>

      <div className="bg-white rounded-[14px] shadow-soft overflow-x-auto">
        {workflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <WorkflowIconLucide className="w-8 h-8 text-black/25 mb-3" />
            <p className="text-sm font-medium text-black">No workflows yet</p>
            <p className="text-sm text-black/50 mt-1">
              Create one to automate a tag, a stage move, or a sequence of messages.
            </p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-black/[0.06]">
            <thead className="bg-black/[0.02]">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Trigger
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Steps
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-black/[0.06]">
              {workflows.map((w) => {
                const chain = describeChain(w);
                return (
                  <tr key={w.id} className="hover:bg-black/[0.03] align-top">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
                      {w.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-black/60">
                      {w.trigger_type}
                    </td>
                    {/* The chain, rendered as an ordered list of steps with
                        their per-step delays. */}
                    <td className="px-6 py-4 text-sm text-black/60">
                      <ol className="space-y-1">
                        {chain.map((step, i) => (
                          <li key={i} className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-5 h-5 text-[10px] font-medium rounded-full border border-black/10 text-black/50 shrink-0">
                              {i + 1}
                            </span>
                            {step.delay > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs text-black/40">
                                <Clock className="w-3 h-3" />
                                {step.delay}h
                              </span>
                            )}
                            <span>{step.text}</span>
                          </li>
                        ))}
                      </ol>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {/* Active/Inactive differentiated by fill vs. outline +
                          icon shape, not color. */}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${
                          w.is_active
                            ? 'bg-black text-white'
                            : 'bg-white text-black/50 border border-dashed border-black/10'
                        }`}
                      >
                        {w.is_active ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Circle className="w-3 h-3" />
                        )}
                        {w.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <Modal title="Create Workflow" onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-black/70">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-black/70">Trigger Type</label>
              {/* tag_added and stage_changed aren't wired to real events yet --
                  those workflows only run when "Run Workflow" is clicked on a
                  contact. The other three are real automatic triggers fired by
                  runTriggeredWorkflows (lib/workflows.ts): form_submitted
                  (intake), appointment_booked / appointment_no_show
                  (appointments board). */}
              <select
                value={triggerType}
                onChange={(e) =>
                  setTriggerType(
                    e.target.value as
                      | 'tag_added'
                      | 'stage_changed'
                      | 'form_submitted'
                      | 'appointment_booked'
                      | 'appointment_no_show'
                  )
                }
                className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
              >
                <option value="tag_added">Tag Added</option>
                <option value="stage_changed">Stage Changed</option>
                <option value="form_submitted">Form Submitted</option>
                <option value="appointment_booked">Appointment Booked</option>
                <option value="appointment_no_show">Appointment No-Show</option>
              </select>
            </div>

            {/* ---- Step builder ---- */}
            <div>
              <label className="block text-sm font-medium text-black/70 mb-2">
                Steps (run in order)
              </label>
              <div className="space-y-3">
                {steps.map((s, i) => (
                  <div key={i} className="border border-black/[0.06] rounded-lg p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-black/50">Step {i + 1}</span>
                      {steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStep(i)}
                          className="text-black/40 hover:text-black"
                          aria-label={`Remove step ${i + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Delay before this step. For the first step it's the
                        wait after the trigger; for later steps it's the wait
                        after the previous step completes. */}
                    <div>
                      <label className="block text-xs font-medium text-black/60">
                        Wait before (hours)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={s.delayHours}
                        onChange={(e) => updateStep(i, { delayHours: e.target.value })}
                        placeholder="0 = immediately"
                        className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-black/60">Action</label>
                      <select
                        value={s.actionType}
                        onChange={(e) =>
                          updateStep(i, { actionType: e.target.value as ActionType })
                        }
                        className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
                      >
                        <option value="add_tag">Add Tag</option>
                        <option value="move_stage">Move Stage</option>
                        <option value="send_message">Send Message</option>
                      </select>
                    </div>

                    {s.actionType === 'send_message' ? (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-black/60">Channel</label>
                          <select
                            value={s.channel}
                            onChange={(e) =>
                              updateStep(i, { channel: e.target.value as 'sms' | 'email' })
                            }
                            className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
                          >
                            <option value="sms">SMS</option>
                            <option value="email">Email</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-black/60">Message</label>
                          <textarea
                            value={s.message}
                            onChange={(e) => updateStep(i, { message: e.target.value })}
                            rows={3}
                            placeholder="Hi {{first_name}}, ..."
                            className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
                          />
                          <p className="text-xs text-black/40 mt-1">
                            <code className="bg-black/[0.04] px-1 rounded">{'{{first_name}}'}</code> is
                            swapped for the contact&apos;s first name at run time.
                          </p>
                        </div>
                      </>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-black/60">
                          {s.actionType === 'add_tag' ? 'Tag Name' : 'Stage Name'}
                        </label>
                        <input
                          type="text"
                          value={s.actionValue}
                          onChange={(e) => updateStep(i, { actionValue: e.target.value })}
                          placeholder={
                            s.actionType === 'add_tag' ? 'e.g. follow-up-sent' : 'e.g. Closed Won'
                          }
                          className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addStep}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-black/10 rounded-full hover:bg-black/[0.03]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add step
              </button>
            </div>

            {errorMsg && <p className="text-sm text-black/50">{errorMsg}</p>}
            <div className="flex justify-end space-x-2 mt-4">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-white text-black border border-black/10 text-sm font-medium rounded-full hover:bg-black/[0.03]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={submitting || !canSave}
                className="px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
