import { useCallback, useEffect, useRef, useState } from "react";

export type DashboardTaskKind = "generate" | "analyze";
export type DashboardTaskPhase = 0 | 1 | 2 | "failed";

const timings = {
  generate: [340, 430, 430],
  analyze: [230, 320, 350],
} as const;

/** Give each status time to paint. Commit only after the calculation succeeds. */
export function useDashboardTask(kind: DashboardTaskKind) {
  const [phase, setPhase] = useState<DashboardTaskPhase | null>(null);
  const timer = useRef<number | null>(null);
  const stop = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const cancel = useCallback(() => {
    stop();
    setPhase(null);
  }, [stop]);
  useEffect(() => stop, [stop]);

  const start = useCallback(
    <T>(calculate: () => T, apply: (result: T) => void) => {
      if (timer.current !== null) return;
      const [prepareTime, calculationTime, finishTime] = timings[kind];
      const wait = (duration: number, callback: () => void) => {
        timer.current = window.setTimeout(callback, duration);
      };
      const fail = () => {
        stop();
        setPhase("failed");
      };

      setPhase(0);
      wait(prepareTime, () => {
        setPhase(1);
        wait(calculationTime, () => {
          try {
            const result = calculate();
            setPhase(2);
            wait(finishTime, () => {
              try {
                apply(result);
                stop();
                setPhase(null);
              } catch {
                fail();
              }
            });
          } catch {
            fail();
          }
        });
      });
    },
    [kind, stop],
  );

  return { phase, start, cancel };
}
