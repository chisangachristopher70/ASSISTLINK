"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Tabs({
  tabs,
  children,
}: {
  tabs: { key: string; label: string; content?: ReactNode }[];
  children?: ReactNode;
}) {
  const [active, setActive] = useState(tabs[0]?.key);
  const selected = tabs.find((tab) => tab.key === active);
  return (
    <div>
      <div className="flex gap-1 border-b border-white/[0.06] px-3 pt-3">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActive(tab.key)}
            className={cn(
              "rounded-t-lg px-3 py-2 text-[12px] font-medium transition",
              active === tab.key
                ? "bg-white/[0.05] text-white shadow-[inset_0_-1px_0_rgba(34,211,238,0.5)]"
                : "text-slate-500 hover:text-slate-300",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div>{selected?.content ?? children}</div>
    </div>
  );
}
