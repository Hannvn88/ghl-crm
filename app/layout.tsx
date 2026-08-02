import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import LoadingScreen from "@/components/LoadingScreen";

// Inter is the app's single UI typeface -- it matches the reference design
// (all headings, labels, and body use one family; hierarchy comes from
// weight/size, not a second font). Exposed as --font-sans so globals.css
// can point the body at it.
const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CRM",
  description: "A minimal black-and-white CRM with automations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      {/* This is the true App Router root layout -- the only layout that
          renders <html>/<body>. It applies to every route in the app,
          including the public app/intake page, so it only holds things
          every page needs: the font, a safe default background/text color,
          and the one-time intro loader.
          bg/text colors are set explicitly (not left to inherit from
          globals.css) because this app has no real dark mode support --
          without this, a browser/OS dark preference could flip the theme
          via the media query in globals.css. This should read as a clean,
          calm off-white app with black text and UI elements, never a dark
          theme.
          LoadingScreen wraps everything so the black "CRM" intro plays once
          on first load and then fades out to reveal the app underneath. */}
      <body className="min-h-full bg-[#fafafa] text-black">
        <LoadingScreen>{children}</LoadingScreen>
      </body>
    </html>
  );
}
