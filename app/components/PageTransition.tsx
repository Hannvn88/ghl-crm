// app/components/PageTransition.tsx
// Wraps each page's content so it fades in on navigation instead of just
// popping in. No animation library -- just Tailwind's transition-opacity
// utility plus a React remount trick to make sure the fade actually
// restarts on every navigation:
//
//   1. FadeIn is given `key={pathname}` from the wrapper below. Changing
//      an element's `key` tells React to throw away the old instance and
//      mount a brand new one -- so every route change gets a fresh
//      `visible` state starting at `false`, instead of reusing whatever
//      state was left over from the previous page.
//   2. On mount, `visible` is `false`, so the content renders at
//      opacity-0 for that first frame.
//   3. The effect flips `visible` to `true` one animation frame later,
//      and because `transition-opacity duration-300` is already on the
//      element, the browser animates from opacity-0 to opacity-100
//      instead of just snapping straight to visible.
//
// This has to be a Client Component ("use client") because it uses
// useState/useEffect and reads the current route via usePathname() --
// none of that works in a Server Component. The page content passed in
// as `children` can still be (and is) rendered on the server as normal;
// wrapping it in a Client Component here doesn't change that.
"use client";

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

function FadeIn({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className={`transition-opacity duration-300 ease-out ${visible ? 'opacity-100' : 'opacity-0'}`}>
      {children}
    </div>
  );
}

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <FadeIn key={pathname}>{children}</FadeIn>;
}
