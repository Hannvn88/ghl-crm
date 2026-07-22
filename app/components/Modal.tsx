// app/components/Modal.tsx
// Shared modal shell used by every form/panel in the app (New Contact,
// Run Workflow, New Appointment, Create Workflow, Messages history, ...).
// Centralizing it here means the mobile-responsive behavior only has to
// be gotten right once instead of copy-pasted into five files.
//
// Responsive behavior: below the "md" breakpoint (768px) the modal fills
// the entire viewport edge-to-edge (h-full, no rounded corners, no
// surrounding backdrop margin) -- a tiny centered box is hard to use with
// a thumb on a 375px-wide phone screen. At "md" and above it becomes a
// normal centered card with a max width, rounded corners, and a visible
// backdrop around it.
"use client";

import { X } from 'lucide-react';

export default function Modal({
  title,
  onClose,
  children,
  widthClassName = 'md:max-w-md',
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  // Lets a specific modal opt into a wider card on desktop (e.g. the
  // Messages history panel) while still filling the screen on mobile.
  widthClassName?: string;
}) {
  return (
    // z-[60]: strictly above the floating tubelight navbar (z-50, see
    // app/components/ui/tubelight-navbar.tsx) so a modal always covers it
    // instead of relying on DOM-order tie-breaking at an equal z-index.
    <div className="fixed inset-0 z-[60] bg-black/60 flex md:items-center md:justify-center">
      <div
        className={`bg-white w-full h-full md:h-auto md:max-h-[85vh] md:rounded-xl md:border md:border-gray-200 md:shadow-2xl flex flex-col ${widthClassName}`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 shrink-0">
          <h2 className="text-lg font-semibold text-black">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100 hover:text-black"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
