import type { Metadata, Viewport } from "next";
import "./globals.css";
import { APP_NAME } from "@/lib/platform";

export const metadata: Metadata = {
  title: {
    default: "AssistLink — consent-first remote support",
    template: "%s · AssistLink",
  },
  description:
    "AssistLink is a consent-based Android-to-Android remote support platform. Temporary session codes, approved screen sharing, audited sessions.",
  applicationName: APP_NAME,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#050b16",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-svh bg-ink-950 text-slate-200">{children}</body>
    </html>
  );
}
