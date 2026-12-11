"use client";

import { useEffect, useState } from "react";

/**
 * A wall clock that only changes on a timer, so components re-render on a known
 * cadence instead of reading Date.now() during render.
 *
 * Returns the timestamp captured at module evaluation on the server and at
 * hydration on the client, then advances once per interval.
 */
export function useNowBucket(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
