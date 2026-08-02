'use client';

import { useState, useEffect } from 'react';

// The intro wordmark uses the site's own font (Inter, loaded in
// app/layout.tsx and exposed as the --font-sans CSS variable), so the
// glowing "CRM" matches the top-bar brand mark exactly -- no separate
// font import.

// Wraps the whole app (from app/layout.tsx). Shows a black screen with a
// glowing "CRM" wordmark once on first load, then fades the overlay out to
// reveal whatever is passed in as children. Because it lives in the root
// layout -- which persists across client-side navigations -- the effect
// runs a single time per full page load, not on every route change.
export default function LoadingScreen({ children }: { children: React.ReactNode }) {
  const [showLoader, setShowLoader] = useState(true); // whether the overlay is still mounted
  const [fadeOut, setFadeOut] = useState(false); // triggers the fade-out transition

  useEffect(() => {
    // start fading out once the glow animation has had time to play (1.6s)
    const fadeTimer = setTimeout(() => setFadeOut(true), 1600);
    // fully unmount the overlay after the 0.8s fade transition finishes
    const removeTimer = setTimeout(() => setShowLoader(false), 2400);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  return (
    <>
      {showLoader && (
        <div className={`loader-overlay ${fadeOut ? 'fade-out' : ''}`} aria-hidden="true">
          <span className="loader-text">CRM</span>
        </div>
      )}
      {children}

      <style jsx>{`
        .loader-overlay {
          position: fixed;
          inset: 0;
          background: #000;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          /* controls the fade-out when .fade-out is added */
          transition: opacity 0.8s ease;
        }
        .loader-overlay.fade-out {
          opacity: 0;
          pointer-events: none; /* lets clicks through once it's fading */
        }
        .loader-text {
          /* The site's own font (Inter), matching the top-bar wordmark:
             heavy weight, tight tracking. */
          font-family: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
          font-size: 3rem;
          font-weight: 700;
          letter-spacing: -0.01em;
          color: #fff;
          /* runs once on mount: dim -> glow -> settle */
          animation: glow 1.6s ease-in-out forwards;
        }
        @keyframes glow {
          0% {
            opacity: 0.2;
            text-shadow: 0 0 0px rgba(255, 255, 255, 0);
          }
          50% {
            opacity: 1;
            text-shadow:
              0 0 20px rgba(255, 255, 255, 0.8),
              0 0 40px rgba(147, 197, 253, 0.6);
          }
          100% {
            opacity: 1;
            text-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .loader-text {
            animation-duration: 0.01ms;
            opacity: 1;
          }
        }
      `}</style>
    </>
  );
}
