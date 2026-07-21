// app/(app)/pipeline/PipelineBoard.tsx
// Client component that renders the kanban board and handles deal moves.

"use client";

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Stage, Contact, Deal } from '@/lib/types';

// ---------- Props ----------
interface PipelineBoardProps {
  stages: Stage[];
  deals: Deal[];
}

export default function PipelineBoard({ stages, deals }: PipelineBoardProps) {
  const [dealList, setDealList] = useState<Deal[]>(deals);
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
    // by side, so this page keeps p-8 for consistent outer spacing but
    // skips the content-width cap the table-based pages use.
    <div className="p-8">
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Pipeline</h1>
      <div className="flex space-x-4 overflow-x-auto">
        {stages.map((stage) => (
          <div
            key={stage.id}
            className="bg-gray-50 rounded-lg border border-gray-200 p-3 w-64 flex-shrink-0"
          >
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">
              {stage.name}
            </h2>
            <div className="space-y-2">
              {dealList
                .filter((d) => d.stage_id === stage.id)
                .map((deal) => (
                  <div
                    key={deal.id}
                    className="bg-white rounded-md border border-gray-200 shadow-sm p-3 cursor-pointer hover:shadow"
                    onClick={() => setSelectedDealId(deal.id)}
                  >
                    <div className="text-sm font-medium text-gray-900">
                      {deal.contacts.first_name} {deal.contacts.last_name}
                    </div>
                    <div className="text-sm text-gray-600">
                      ${deal.value.toLocaleString()}
                    </div>
                    {selectedDealId === deal.id && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {stages
                          .filter((s) => s.id !== stage.id)
                          .map((s) => (
                            <button
                              key={s.id}
                              className="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100"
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
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
