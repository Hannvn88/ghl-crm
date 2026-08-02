// app/(app)/pipeline/PipelineBoard.tsx
// Client component that renders the kanban board and handles deal moves.

"use client";

import { useState } from 'react';
import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import { useAuth } from '@/app/components/AuthProvider';
import type { Stage, Deal } from '@/lib/types';

// ---------- Props ----------
interface PipelineBoardProps {
  stages: Stage[];
  deals: Deal[];
}

export default function PipelineBoard({ stages, deals }: PipelineBoardProps) {
  const { canEdit } = useAuth();
  const [dealList, setDealList] = useState<Deal[]>(deals);
  // Read-only visitors can't select a card to reveal move controls.
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);

  // Handle moving a deal to a new stage.
  const moveDeal = async (dealId: string, newStageId: string) => {
    const { error } = await supabase
      .from('deals')
      .update({ stage_id: newStageId })
      .eq('id', dealId);
    if (error) {
      console.error('Failed to update deal:', error);
      return;
    }
    // Update local state for immediate UI feedback.
    setDealList((prev) =>
      prev.map((d) => (d.id === dealId ? { ...d, stage_id: newStageId } : d))
    );
    setSelectedDealId(null);
  };

  return (
    // No max-w/mx-auto wrapper here (unlike contacts/workflows) -- the
    // kanban columns need the full width of the viewport to lay out side
    // by side, so this page keeps consistent outer padding but skips the
    // content-width cap the table-based pages use. On mobile the column
    // row itself scrolls horizontally (overflow-x-auto below), which is
    // the same"scroll instead of reflow" approach used for the data
    // tables on the other pages -- a kanban board doesn't really have a
    // sensible"stacked card" reflow anyway.
    <div className="p-4 sm:p-8">
      <div className="mb-6">
        <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">Pipeline</h1>
        <p className="text-sm text-black/50 mt-1">Track deals as they move through each stage.</p>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {stages.map((stage) => {
          const stageDeals = dealList.filter((d) => d.stage_id === stage.id);
          return (
            <div
              key={stage.id}
              className="bg-black/[0.02] rounded-[14px] border border-black/[0.06] p-3 w-64 shrink-0"
            >
              <h2 className="text-xs font-semibold text-black/50 uppercase tracking-wider mb-3 px-1">
                {stage.name} <span className="text-black/40">({stageDeals.length})</span>
              </h2>
              <div className="space-y-2">
                {stageDeals.length === 0 ? (
                  <p className="text-xs text-black/40 px-1 py-4 text-center">No deals</p>
                ) : (
                  stageDeals.map((deal) => (
                    <div
                      key={deal.id}
                      // Interactive deal cards get the shared hover-lift
                      // (subtle shadow + 1px rise) instead of the old
                      // hard-border-on-hover, matching the soft-shadow system.
                      className={`bg-white rounded-[14px] shadow-soft p-3 ${
                        canEdit ? 'cursor-pointer hover-lift' : ''
                      }`}
                      // Only editors can select a card to reveal move controls.
                      onClick={canEdit ? () => setSelectedDealId(deal.id) : undefined}
                    >
                      <div className="text-sm font-medium text-black">
                        {deal.contacts.first_name} {deal.contacts.last_name}
                      </div>
                      <div className="text-sm text-black/50">${deal.value.toLocaleString()}</div>
                      {canEdit && selectedDealId === deal.id && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {stages
                            .filter((s) => s.id !== stage.id)
                            .map((s) => (
                              <button
                                key={s.id}
                                className="px-2 py-1 text-xs font-medium text-black border border-black/10 rounded-full hover:bg-black/[0.03]"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveDeal(deal.id, s.id);
                                }}
                              >
                                Move to {s.name}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
