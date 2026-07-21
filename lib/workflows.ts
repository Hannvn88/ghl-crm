// lib/workflows.ts
// Shared workflow execution logic. This is the one place that knows how
// to actually carry out a workflow's actions -- both the manual "Run
// Workflow" button on the contacts page and the automatic form_submitted
// trigger on the public intake page call into this same function, so
// there is only one implementation of "what does add_tag/move_stage
// actually do" to keep correct.
import { supabase } from '@/lib/supabase';
import type { Workflow } from '@/lib/types';

// Run a workflow's actions against a single contact (by id), then log the
// outcome to workflow_runs. Every run -- success or failure, manual or
// automatic -- gets logged, so there's one audit trail for all of them.
export async function runWorkflow(
  contactId: string,
  workflow: Workflow
): Promise<'success' | 'failed'> {
  let status: 'success' | 'failed' = 'success';
  try {
    const action = workflow.actions[0];
    if (!action) throw new Error('Workflow has no actions defined');

    if (action.type === 'add_tag') {
      // contact_tags stores a tag_id foreign key, not the tag text, so
      // first resolve the name to an id -- same lookup pattern as
      // move_stage below, matched case-insensitively against tags.name.
      const { data: existingTag, error: tagLookupError } = await supabase
        .from('tags')
        .select('id')
        .ilike('name', action.value)
        .maybeSingle();
      if (tagLookupError) throw tagLookupError;

      let tagId = existingTag?.id;

      if (!tagId) {
        // No tag with that name yet -- create it and use the new id.
        const { data: newTag, error: createTagError } = await supabase
          .from('tags')
          .insert({ name: action.value })
          .select('id')
          .single();
        if (createTagError || !newTag) {
          throw createTagError ?? new Error('Failed to create tag');
        }
        tagId = newTag.id;
      }

      const { error: contactTagError } = await supabase
        .from('contact_tags')
        .insert({ contact_id: contactId, tag_id: tagId });
      if (contactTagError) throw contactTagError;
    } else if (action.type === 'move_stage') {
      // The target value is free text entered on the workflow form, so we
      // match it against pipeline_stages.name to find the stage id.
      const { data: stage, error: stageError } = await supabase
        .from('pipeline_stages')
        .select('id')
        .eq('name', action.value)
        .single();
      if (stageError || !stage) {
        throw new Error(`No pipeline stage named "${action.value}"`);
      }

      // A contact can have multiple deals; we move the most recently
      // created one since there's no "primary deal" concept yet.
      const { data: deal, error: dealError } = await supabase
        .from('deals')
        .select('id')
        .eq('contact_id', contactId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      if (dealError || !deal) {
        throw new Error('This contact has no deal to move');
      }

      const { error: updateError } = await supabase
        .from('deals')
        .update({ stage_id: stage.id })
        .eq('id', deal.id);
      if (updateError) throw updateError;
    }
  } catch (err) {
    console.error('Workflow run failed:', err);
    status = 'failed';
  }

  // Log the run regardless of outcome.
  const { error: logError } = await supabase.from('workflow_runs').insert({
    workflow_id: workflow.id,
    contact_id: contactId,
    status,
  });
  if (logError) console.error('Failed to log workflow run:', logError);

  return status;
}
