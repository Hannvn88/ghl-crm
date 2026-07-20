// app/pipeline/PipelineBoard.tsx
// Client component that renders the kanban board and handles deal moves.

"use client";

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

// ---------- Types ----------
// These types match those defined in the server page.
type Stage = {
  id: string;
  name: string;
  position: number;
};

type Contact = {
  first_name: string;
  last_name: string;
};
type Deal = {
  id: string;
  contact_id: string;
  stage_id: string;
  value: number;
  created_at: string;
  contacts: Contact;
};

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
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Pipeline Board</h1>
      <div className="flex space-x-4 overflow-x-auto">
        {stages.map((stage) => (
          <div key={stage.id} className="bg-gray-100 rounded p-2 w-64 flex-shrink-0">
            <h2 className="text-lg font-semibold mb-2">{stage.name}</h2>
            <div className="space-y-2">
              {dealList
                .filter((d) => d.stage_id === stage.id)
                .map((deal) => (
                  <div
                    key={deal.id}
                    className="bg-white rounded shadow p-2 cursor-pointer"
                    onClick={() => setSelectedDealId(deal.id)}
                  >
                    <div className="font-medium">
                      {deal.contacts.first_name} {deal.contacts.last_name}
                    </div>
                    <div className="text-sm text-gray-600">
                      ${deal.value.toLocaleString()}
                    </div>
                    {selectedDealId === deal.id && (
                      <div className="mt-2">
                        {stages
                          .filter((s) => s.id !== stage.id)
                          .map((s) => (
                            <button
                              key={s.id}
                              className="text-sm text-blue-600 hover:underline mr-2"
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
