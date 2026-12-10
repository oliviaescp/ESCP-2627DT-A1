import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";

export function AppLaunch({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<"opening" | "handoff" | "ready">(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "ready";
    try {
      return sessionStorage.getItem("daishi.intro.seen") === "yes"
        ? "ready"
        : "opening";
    } catch {
      return "opening";
    }
  });

  const finish = useCallback((handoff: boolean) => {
    try {
      sessionStorage.setItem("daishi.intro.seen", "yes");
    } catch {
      /* Continue when session storage is disabled. */
    }
    setPhase(handoff ? "handoff" : "ready");
  }, []);

  useEffect(() => {
    if (phase === "ready") return;
    if (phase === "handoff") {
      const timer = window.setTimeout(() => setPhase("ready"), 220);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => finish(true), 1050);
    const skip = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish(false);
    };
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotion = (event: MediaQueryListEvent) => {
      if (event.matches) finish(false);
    };
    motion.addEventListener("change", handleMotion);
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
      motion.removeEventListener("change", handleMotion);
    };
  }, [phase, finish]);

  return (
    <>
      {phase !== "opening" && children}
      {phase !== "ready" && (
        <main
          className={
            phase === "handoff"
              ? "launch-screen launch-handoff"
              : "launch-screen"
          }
          aria-label="dAIshi launch"
          aria-hidden={phase === "handoff" || undefined}
        >
          <div className="launch-brand">
            <span className="launch-mark" aria-hidden="true">
              <Icon name="trend" size={64} />
            </span>
            <h1 className="launch-name">dAIshi</h1>
          </div>
          {phase === "opening" && (
            <button className="launch-skip" onClick={() => finish(false)}>
              Skip intro
            </button>
          )}
        </main>
      )}
    </>
  );
}
