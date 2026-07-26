import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* This is the true App Router root layout -- the only layout that
          renders <html>/<body>. It applies to every route in the app,
          including the public app/intake page, so it only holds things
          every page needs: fonts and a safe default background/text
          color. It intentionally does NOT render the nav -- that lives
          in app/(app)/layout.tsx now, scoped to just the internal CRM
          routes, so /intake stays a plain public page.
          bg-white/text-gray-900 are set explicitly (not left to inherit
          from globals.css) because this app has no real dark mode
          support -- without this, a browser/OS dark preference flips
          --background to near-black via the media query in globals.css
          and swallows dark heading text. This should read as a clean
          white app with black/dark-gray text and UI elements, never a
          dark theme. */}
      <body className="min-h-full bg-white text-gray-900">{children}</body>
    </html>
  );
}
