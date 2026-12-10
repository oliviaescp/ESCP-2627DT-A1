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
import { buildDashboard, refreshSampleSources } from "./workflow";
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
type Action = { type: "patch"; patch: Partial<Workspace> } | { type: "reset" };
function workspaceReducer(state: Workspace, action: Action): Workspace {
  return action.type === "reset" ? { ...empty } : { ...state, ...action.patch };
}
const Context = createContext<null | {
  state: Workspace;
  patch: (patch: Partial<Workspace>) => void;
  persistPatch: (patch: Partial<Workspace>) => boolean;
  storageMessage: string;
  clear: () => void;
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
      result.workspace = {
        ...saved,
        draft: saved.draft && refreshSampleSources(saved.draft),
        pausedSetup: saved.pausedSetup && {
          ...saved.pausedSetup,
          draft: refreshSampleSources(saved.pausedSetup.draft),
        },
        dashboards: saved.dashboards.map((dashboard) => {
          const updated = refreshSampleSources(dashboard);
          return updated === dashboard
            ? dashboard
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
  const [storageMessage, setMessage] = useState(loaded.current.message ?? "");
  const current = useRef(state);
  current.current = state;
  const persist = (workspace: Workspace) => {
    if (blocked) return false;
    const result = saveWorkspace(workspace, workspaceSchema);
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
      persist(current.current);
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
      return;
    }
    setBlocked(false);
    dispatch({ type: "reset" });
    setMessage("Local workspace deleted.");
  };
  return (
    <Context.Provider
      value={{
        state,
        patch: (patch) => dispatch({ type: "patch", patch }),
        persistPatch: (patch) => {
          dispatch({ type: "patch", patch });
          return persist({ ...current.current, ...patch });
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
