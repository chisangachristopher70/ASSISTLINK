"use client";

import { useState } from "react";
import { FlaskConical, X } from "lucide-react";

/** Persistent, dismissible-only-for-the-tab banner labelling the demo backend. */
export function BackendNotice({ demo }: { demo: boolean }) {
  const [hidden, setHidden] = useState(false);
  if (!demo || hidden) return null;
  return (
    <div className="border-b border-amber-400/15 bg-amber-400/[0.05] px-4 py-2 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center gap-2 text-[11px] text-amber-200/80">
        <FlaskConical className="size-3.5 shrink-0" />
        <span className="leading-relaxed">
          <strong className="font-semibold text-amber-100">Demonstration environment.</strong>{" "}
          Screen sharing here is real browser-to-browser WebRTC. Android MediaProjection capture
          and AccessibilityService input require the Kotlin companion app and will not run in this
          tab.
        </span>
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="ml-auto shrink-0 text-amber-200/60 hover:text-amber-100"
          aria-label="Dismiss demo notice"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
