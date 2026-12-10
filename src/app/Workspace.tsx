import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Dashboard, Draft, GuideProgress } from "../domain/models";
import {
  loadWorkspace,
  saveWorkspace,
  clearWorkspace,
} from "../infrastructure/persistence";
import { workspaceSchema } from "../infrastructure/schema";
import {
  buildDashboard,
  refreshDashboardWarnings,
  refreshSampleSources,
  withMappedSourceDates,
} from "./workflow";
export type Workspace = {
  draft: Draft | null;
  draftStep: number;
  editingDashboardId: string | null;
  pausedSetup: {
    draft: Draft;
    draftStep: number;
    editingDashboardId: string | null;
  } | null;
  dashboards: Dashboard[];
  activeDashboardId: string | null;
  theme: "light" | "dark" | "system";
  interfaceSounds: boolean;
  freshnessDays: number;
  guideSeen: boolean;
  guideProgress: GuideProgress | null;
};
const empty: Workspace = {
  draft: null,
  draftStep: 0,
  editingDashboardId: null,
  pausedSetup: null,
  dashboards: [],
  activeDashboardId: null,
  theme: "system",
  interfaceSounds: false,
  freshnessDays: 45,
  guideSeen: false,
  guideProgress: null,
};
type WorkspaceUpdate =
  Partial<Workspace> | ((state: Workspace) => Partial<Workspace>);
type Action =
  | { type: "patch"; update: WorkspaceUpdate }
  | { type: "replace"; state: Workspace };
function workspaceReducer(state: Workspace, action: Action): Workspace {
  if (action.type === "replace") return action.state;
  const changes =
    typeof action.update === "function" ? action.update(state) : action.update;
  return Object.keys(changes).length ? { ...state, ...changes } : state;
}
const Context = createContext<null | {
  state: Workspace;
  patch: (update: WorkspaceUpdate) => void;
  persistPatch: (patch: Partial<Workspace>) => boolean;
  restore: (state: Workspace) => string | undefined;
  storageMessage: string;
  clear: () => boolean;
  blocked: boolean;
}>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const loaded = useRef<ReturnType<typeof loadWorkspace<Workspace>> | null>(
    null,
  );
  if (!loaded.current) {
    const result = loadWorkspace(workspaceSchema);
    const saved = result.workspace;
    if (saved) {
      const now = new Date().toISOString();
      result.workspace = {
        ...saved,
        draft:
          saved.draft &&
          withMappedSourceDates(refreshSampleSources(saved.draft)),
        pausedSetup: saved.pausedSetup && {
          ...saved.pausedSetup,
          draft: withMappedSourceDates(
            refreshSampleSources(saved.pausedSetup.draft),
          ),
        },
        dashboards: saved.dashboards.map((dashboard) => {
          const updated = withMappedSourceDates(
            refreshSampleSources(dashboard),
          );
          return updated === dashboard
            ? dashboard.updatedAt.slice(0, 10) === now.slice(0, 10)
              ? dashboard
              : refreshDashboardWarnings(dashboard, saved.freshnessDays, now)
            : buildDashboard(
                updated,
                dashboard.name,
                dashboard,
                saved.freshnessDays,
              );
        }),
      };
    }
    loaded.current = result;
  }
  const [state, dispatch] = useReducer(
    workspaceReducer,
    loaded.current.workspace ?? empty,
  );
  const [blocked, setBlocked] = useState(loaded.current.blocked);
  const [storageMessage, setMessage] = useState(
    loaded.current.message ??
      (loaded.current.workspace ? "Saved on this browser." : ""),
  );
  const current = useRef(state);
  const lastSavedState = useRef(state);
  const savedRevision = useRef(loaded.current.revision ?? null);
  current.current = state;
  const persist = (workspace: Workspace) => {
    if (blocked) return false;
    const result = saveWorkspace(workspace, workspaceSchema, undefined, {
      expectedRevision: savedRevision.current,
    });
    if (result.ok) {
      savedRevision.current = result.revision ?? null;
      lastSavedState.current = workspace;
    }
    setMessage(
      result.ok
        ? "Saved on this browser."
        : (result.message ??
            "Storage is unavailable. Your changes are in memory only."),
    );
    return result.ok;
  };
  useEffect(() => {
    if (blocked) return;
    const save = () => {
      if (current.current !== lastSavedState.current) persist(current.current);
    };
    const timer = setTimeout(save, 300);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [state, blocked]);
  const clear = () => {
    const result = clearWorkspace();
    if (!result.ok) {
      setMessage(
        result.message ??
          "Could not delete browser data. Try browser site settings.",
      );
      return false;
    }
    setBlocked(false);
    savedRevision.current = null;
    lastSavedState.current = empty;
    dispatch({ type: "replace", state: empty });
    setMessage("Local workspace deleted.");
    return true;
  };
  return (
    <Context.Provider
      value={{
        state,
        patch: (update) => dispatch({ type: "patch", update }),
        persistPatch: (patch) => {
          const next = { ...current.current, ...patch };
          dispatch({ type: "replace", state: next });
          return persist(next);
        },
        restore: (workspace) => {
          const result = saveWorkspace(workspace, workspaceSchema, undefined, {
            restoreBackup: true,
          });
          if (!result.ok)
            return (
              result.message ??
              "The workspace could not be restored. Your previous data is unchanged."
            );
          savedRevision.current = result.revision ?? null;
          lastSavedState.current = workspace;
          dispatch({ type: "replace", state: workspace });
          setBlocked(false);
          setMessage("Workspace restored and saved on this browser.");
        },
        storageMessage,
        clear,
        blocked,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const c = useContext(Context);
  if (!c) throw new Error("Workspace provider missing");
  return c;
}
