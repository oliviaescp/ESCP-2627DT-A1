import { useEffect, useState } from "react";

export function OfflineNotice({ online }: { online: boolean }) {
  const [ready, setReady] = useState(() =>
    Boolean(navigator.serviceWorker?.controller),
  );
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    void navigator.serviceWorker.ready.then(() => {
      if (!signal.aborted) setReady(true);
    });
    void navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (signal.aborted) return;
        const sync = () => {
          setReady(registration.active?.state === "activated");
          setUpdateReady(Boolean(registration.active && registration.waiting));
        };
        const watch = () => {
          registration.installing?.addEventListener("statechange", sync, {
            signal,
          });
          sync();
        };
        registration.addEventListener("updatefound", watch, { signal });
        watch();
      })
      .catch(() => undefined);
    return () => listeners.abort();
  }, []);

  if (!online) {
    return (
      <p role="status" className="notice">
        {ready
          ? "You’re offline. You can reopen this workspace and use your saved dashboards."
          : "You’re offline. You can use this open workspace. Reconnect before closing the app."}
      </p>
    );
  }
  if (updateReady) {
    return (
      <p role="status" className="notice">
        A new version is ready. Close tabs for this site, then open dAIshi again
        to update.
      </p>
    );
  }
  return null;
}
