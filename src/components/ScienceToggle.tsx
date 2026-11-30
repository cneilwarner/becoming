"use client";

import { useEffect, useSyncExternalStore } from "react";

const KEY = "goals-science";
const EVENT = "goals-science-change";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** Shows or hides the research notes on the Goals page. On by default; remembered per browser. */
export function ScienceToggle({ target }: { target: string }) {
  const on = useSyncExternalStore(subscribe, read, () => true);
  useEffect(() => {
    document.getElementById(target)?.classList.toggle("gl-science", on);
  }, [on, target]);
  const flip = () => {
    try {
      localStorage.setItem(KEY, on ? "0" : "1");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return (
    <button type="button" className="gl-toggle" aria-pressed={on} onClick={flip}>
      <i />
      Show the science
    </button>
  );
}
