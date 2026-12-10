import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Link,
  Route,
  Routes,
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
import { useWorkspace } from "./Workspace";
import {
  allSources,
  buildDashboard,
  confirmFields,
  newDraft,
  removeSource,
  replaceSource,
  refreshDashboardWarnings,
  withSampleData,
} from "./workflow";
import type {
  Dashboard,
  DecisionEntry,
  Draft,
  GuideLesson,
  SampleScenario,
  Warning,
  WarningReview,
} from "../domain/models";
import {
  getWarningReview,
  warningReviewKey,
  type AlertAction,
} from "../domain/warningReviews";
import { createDataSource, type ParsedFile } from "../infrastructure/parsers";
import { Overview } from "../features/Overview";
import { GuideHelp, QuickGuide } from "../features/QuickGuide";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { DashboardProcessingDialog } from "../components/DashboardProcessing";
import { useDashboardTask } from "./useDashboardTask";
import { openAlertCount } from "../domain/dashboardReview";
import { playInterfaceSound } from "../infrastructure/interfaceSound";
import { OfflineNotice } from "./OfflineNotice";

const Creation = lazy(() => import("../features/Creation"));
const DashboardView = lazy(() =>
  import("../features/DashboardView").then(({ DashboardView }) => ({
    default: DashboardView,
  })),
);
const loadManagement = () => import("../features/Management");
const AlertsView = lazy(() =>
  loadManagement().then(({ AlertsView }) => ({ default: AlertsView })),
);
const SettingsView = lazy(() =>
  loadManagement().then(({ SettingsView }) => ({ default: SettingsView })),
);
const SourcesView = lazy(() =>
  loadManagement().then(({ SourcesView }) => ({ default: SourcesView })),
);
const SourceDetails = lazy(() =>
  loadManagement().then(({ SourceDetails }) => ({ default: SourceDetails })),
);
const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/sources": "Data sources",
  "/alerts": "Alerts",
  "/settings": "Settings",
  "/onboarding/context": "Dashboard setup",
  "/onboarding/kpis": "Choose KPIs",
  "/onboarding/upload": "Add data",
  "/onboarding/mapping": "Review mappings",
  "/onboarding/generating": "Build dashboard",
};

function MissingPage({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <section className="panel stack missing-page">
      <h1>{dashboard ? "Dashboard unavailable" : "Page not found"}</h1>
      <p>
        {dashboard
          ? "This dashboard may have been deleted or saved in another browser. Open a dashboard on this device or restore a workspace backup."
          : "Check the link or return to Overview to open a dashboard."}
      </p>
      <div className="actions">
        <Link className="primary" to="/">
          Go to Overview
        </Link>
        {dashboard && (
          <Link className="secondary" to="/settings">
            Restore a backup
          </Link>
        )}
      </div>
    </section>
  );
}

export default function App() {
  const { state, patch, persistPatch, storageMessage, clear, blocked } =
    useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    phase: openingPhase,
    start: startOpening,
    cancel: cancelOpening,
  } = useDashboardTask("generate");
  const [openingTitle, setOpeningTitle] = useState(
    "Generating sample dashboard",
  );
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{
    text: string;
    undo?: { dashboardId: string; key: string; prior?: WarningReview };
  } | null>(null);
  const [guideHelp, setGuideHelp] = useState<{
    lesson: GuideLesson;
    scenario: SampleScenario;
    path: string;
  } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const main = useRef<HTMLElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const dashboardPath = /^\/dashboards\/([^/]+)$/.exec(location.pathname);
  const routeDashboard = state.dashboards.find(
    ({ id }) => id === dashboardPath?.[1],
  );
  const pageTitle =
    pageTitles[location.pathname] ??
    routeDashboard?.name ??
    (dashboardPath ? "Dashboard unavailable" : "Page not found");
  useEffect(() => {
    document.title = `${pageTitle} · dAIshi`;
  }, [pageTitle]);
  const initialPath = useRef(location.pathname);
  const focusHeading = () => {
    const heading = [...(main.current?.querySelectorAll("h1") ?? [])].find(
      (item) => item.getClientRects().length > 0,
    );
    if (!heading) return false;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    return document.activeElement === heading;
  };
  useEffect(() => {
    if (location.pathname === initialPath.current) return;
    initialPath.current = location.pathname;
    if (location.pathname.startsWith("/onboarding/")) return;
    const content = main.current;
    if (!content) return;
    const observer = new MutationObserver(() => {
      if (focusHeading()) observer.disconnect();
    });
    const frame = requestAnimationFrame(() => {
      if (!focusHeading())
        observer.observe(content, {
          childList: true,
          subtree: true,
          attributeFilter: ["style", "hidden"],
        });
    });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [location.pathname]);
  useLayoutEffect(() => {
    if (!location.pathname.startsWith("/onboarding/")) window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    if (!confirmation) return;
    const frame = confirmation.undo
      ? requestAnimationFrame(() =>
          undoButton.current?.focus({ preventScroll: true }),
        )
      : undefined;
    const timer = window.setTimeout(
      () => setConfirmation(null),
      confirmation.undo ? 9000 : 4200,
    );
    return () => {
      window.clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [confirmation]);
  useEffect(() => {
    setGuideHelp((help) => (help?.path === location.pathname ? help : null));
  }, [location.pathname]);
  useEffect(() => {
    if (location.pathname !== "/") cancelOpening();
  }, [location.pathname, cancelOpening]);
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);
  const sources = allSources(
    state.dashboards,
    state.draft,
    state.pausedSetup?.draft,
  );
  const source = sources.find((s) => s.id === sourceId);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        state.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : state.theme;
      document.documentElement.style.colorScheme =
        document.documentElement.dataset.theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [state.theme]);
  const create = () => {
    if (!state.draft)
      patch({
        draft: newDraft("custom"),
        draftStep: 0,
        editingDashboardId: null,
      });
    navigate(
      `/onboarding/${["context", "kpis", "upload", "mapping", "generating"][state.draft ? Math.min(state.draftStep, 3) : 0]}`,
    );
  };
  const saveAndOpen = (dashboard: Dashboard) => {
    patch(({ dashboards }) => ({
      dashboards: [...dashboards, dashboard],
      activeDashboardId: dashboard.id,
    }));
    navigate(`/dashboards/${dashboard.id}`);
  };
  const openSample = (scenario: SampleScenario) => {
    setOpeningTitle("Generating sample dashboard");
    startOpening(() => {
      const sample = withSampleData(newDraft(scenario));
      return buildDashboard(
        { ...sample, mappings: confirmFields(sample.mappings) },
        undefined,
        undefined,
        state.freshnessDays,
      );
    }, saveAndOpen);
  };
  const openPractice = (dashboard: Dashboard, finishGuide: () => void) => {
    setOpeningTitle("Generating practice dashboard");
    startOpening(
      () =>
        buildDashboard(
          dashboard,
          dashboard.name,
          dashboard,
          state.freshnessDays,
        ),
      (saved) => {
        finishGuide();
        saveAndOpen(saved);
      },
    );
  };
  const writeReview = (
    dashboardId: string,
    key: string,
    review?: WarningReview,
  ) =>
    persistPatch({
      dashboards: state.dashboards.map((saved) => {
        if (saved.id !== dashboardId) return saved;
        const warningReviews = { ...saved.warningReviews };
        if (
          review &&
          (review.note ||
            review.reviewedAt ||
            review.resolvedAt ||
            review.deletedAt)
        )
          warningReviews[key] = review;
        else delete warningReviews[key];
        return { ...saved, warningReviews };
      }),
    });
  const saveReview = (
    dashboard: Dashboard,
    warning: Warning,
    review: WarningReview,
  ) => {
    const persisted = writeReview(
      dashboard.id,
      warningReviewKey(dashboard, warning),
      {
        ...getWarningReview(dashboard, warning),
        ...review,
      },
    );
    setConfirmation({
      text: persisted
        ? "Follow-up saved."
        : "Follow-up kept in this tab. The browser could not save it.",
    });
    if (persisted && state.interfaceSounds) void playInterfaceSound();
  };
  const manageAlert = (
    dashboard: Dashboard,
    warning: Warning,
    action: AlertAction,
  ) => {
    if (action === "delete") return deleteAlert(dashboard, warning);
    const prior = getWarningReview(dashboard, warning);
    const resolved = action === "resolve";
    const persisted = writeReview(
      dashboard.id,
      warningReviewKey(dashboard, warning),
      {
        note: prior?.note ?? "",
        reviewedAt: resolved ? prior?.reviewedAt : undefined,
        resolvedAt: resolved ? new Date().toISOString() : undefined,
      },
    );
    const text = resolved ? "Alert resolved." : "Alert reopened.";
    setConfirmation({
      text: persisted ? text : `${text} This change is only in this tab.`,
    });
  };
  const deleteAlert = (dashboard: Dashboard, warning: Warning) => {
    const key = warningReviewKey(dashboard, warning);
    const prior = getWarningReview(dashboard, warning);
    const persisted = writeReview(dashboard.id, key, {
      note: "",
      deletedAt: new Date().toISOString(),
    });
    setConfirmation({
      text: persisted
        ? "Alert deleted."
        : "Alert deleted in this tab. The browser could not save the change.",
      undo: { dashboardId: dashboard.id, key, prior },
    });
  };
  const saveDecision = (dashboard: Dashboard, entry: DecisionEntry) => {
    const persisted = persistPatch({
      dashboards: state.dashboards.map((saved) =>
        saved.id === dashboard.id
          ? { ...saved, decisions: [entry, ...(saved.decisions ?? [])] }
          : saved,
      ),
    });
    setConfirmation({
      text: persisted
        ? "Decision saved."
        : "Decision kept in this tab. The browser could not save it.",
    });
    if (persisted && state.interfaceSounds) void playInterfaceSound();
  };
  const update = (dashboard: Dashboard) =>
    patch(({ dashboards }) => ({
      dashboards: dashboards.map((saved) =>
        saved.id === dashboard.id ? dashboard : saved,
      ),
    }));
  const edit = (
    d: Dashboard,
    step: "context" | "upload" | "mapping" = "context",
  ) => {
    const sameDraft = state.editingDashboardId === d.id && state.draft;
    if (!sameDraft && state.draft && state.pausedSetup) {
      setNotice(
        "Finish the current dashboard setup before opening another. Your earlier draft is saved.",
      );
      create();
      return;
    }
    patch({
      draft: sameDraft || structuredClone(d),
      draftStep: step === "upload" ? 2 : step === "mapping" ? 3 : 0,
      activeDashboardId: d.id,
      editingDashboardId: d.id,
      pausedSetup:
        !sameDraft && state.draft
          ? {
              draft: state.draft,
              draftStep: state.draftStep,
              editingDashboardId: state.editingDashboardId,
            }
          : state.pausedSetup,
    });
    navigate(`/onboarding/${step}`);
  };
  const deleteSource = (id: string) => {
    patch((latest) => ({
      dashboards: latest.dashboards.map((dashboard) => {
        const changed = removeSource(dashboard, id);
        return changed === dashboard
          ? dashboard
          : buildDashboard(
              changed,
              dashboard.name,
              dashboard,
              latest.freshnessDays,
            );
      }),
      draft: latest.draft ? removeSource(latest.draft, id) : null,
      pausedSetup: latest.pausedSetup && {
        ...latest.pausedSetup,
        draft: removeSource(latest.pausedSetup.draft, id),
      },
    }));
    setSourceId(null);
    setNotice(
      "Source removed from all dashboards. Dependent KPIs now show unavailable until remapped.",
    );
  };
  const replace = (id: string, parsed: ParsedFile) => {
    const replacement = createDataSource(parsed, id);
    const modify = (draft: Draft) => replaceSource(draft, replacement);
    patch((latest) => ({
      dashboards: latest.dashboards.map((dashboard) => {
        const changed = modify(dashboard);
        return changed === dashboard
          ? dashboard
          : buildDashboard(
              changed,
              dashboard.name,
              dashboard,
              latest.freshnessDays,
            );
      }),
      draft: latest.draft ? modify(latest.draft) : null,
      pausedSetup: latest.pausedSetup && {
        ...latest.pausedSetup,
        draft: modify(latest.pausedSetup.draft),
      },
    }));
    setNotice(
      "Source replaced. Its mappings require confirmation; edit the dashboard to review them.",
    );
    if (state.interfaceSounds) void playInterfaceSound();
  };
  const count = state.dashboards.reduce(
    (total, dashboard) => total + openAlertCount(dashboard),
    0,
  );
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="app-header">
        <button className="brand" onClick={() => navigate("/")}>
          <span className="brand-mark" aria-hidden="true">
            <Icon name="trend" size={21} />
          </span>
          <span>dAIshi</span>
        </button>
        <nav className="bottom-nav" aria-label="Primary navigation">
          {[
            ["/", "grid", "Overview"],
            ["/sources", "database", "Sources"],
            ["/alerts", "bell", "Alerts"],
            ["/settings", "settings", "Settings"],
          ].map(([path, icon, label]) => {
            const current =
              path === location.pathname
                ? "page"
                : path === "/" && routeDashboard
                  ? "location"
                  : undefined;
            return (
              <Link
                key={path}
                to={path}
                aria-current={current}
                className={current ? "active" : ""}
              >
                <span className="nav-icon">
                  <Icon name={icon as "grid"} />
                  {path === "/alerts" && count > 0 && (
                    <span className="nav-count">{count}</span>
                  )}
                </span>
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button"
            aria-label="Toggle theme"
            onClick={() =>
              patch({
                theme:
                  document.documentElement.dataset.theme === "dark"
                    ? "light"
                    : "dark",
              })
            }
          >
            <Icon
              name={
                document.documentElement.dataset.theme === "dark"
                  ? "sun"
                  : "moon"
              }
            />
          </button>
          <button
            className="icon-button new-dashboard"
            aria-label="Create dashboard"
            onClick={create}
          >
            <Icon name="plus" size={20} />
            <span className="header-create-label">Create dashboard</span>
          </button>
        </div>
      </header>
      <main id="main" className="content" tabIndex={-1} ref={main}>
        <OfflineNotice online={online} />
        {blocked && (
          <p role="alert" className="error">
            {storageMessage} Clear the local workspace in Settings to enable
            saving; otherwise changes remain in memory.
          </p>
        )}
        {!blocked && storageMessage && !storageMessage.startsWith("Saved") && (
          <p role="status" className="notice">
            {storageMessage}
          </p>
        )}
        {notice && (
          <div role="status" className="notice">
            {notice}
            <button className="text-button" onClick={() => setNotice("")}>
              Dismiss message
            </button>
          </div>
        )}
        <Suspense
          fallback={
            <div className="panel trend-loading" role="status">
              Opening {pageTitle}…{" "}
              <span className="trend-skeleton" aria-hidden="true" />
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={
                <Overview
                  guide={<QuickGuide onOpenPractice={openPractice} />}
                  dashboards={state.dashboards}
                  activeId={state.activeDashboardId}
                  hasDraft={!!state.draft}
                  onCreate={create}
                  onSample={openSample}
                  onOpen={(id) => {
                    patch({ activeDashboardId: id });
                    navigate(`/dashboards/${id}`);
                  }}
                  onDelete={setDeleteId}
                />
              }
            />
            <Route
              path="/dashboards/:dashboardId"
              element={
                <DashboardRoute
                  onEdit={edit}
                  onUpdate={update}
                  onReviewSource={setSourceId}
                  onSaveReview={saveReview}
                  onRecordDecision={saveDecision}
                  onManageAlert={manageAlert}
                  onGuideHelp={(dashboard, lesson) =>
                    setGuideHelp({
                      lesson,
                      scenario:
                        dashboard.context.scenario === "restaurant"
                          ? "restaurant"
                          : "consulting",
                      path: location.pathname,
                    })
                  }
                />
              }
            />
            <Route
              path="/onboarding/:step"
              element={
                <Suspense
                  fallback={
                    <p className="panel" role="status">
                      Opening dashboard setup…
                    </p>
                  }
                >
                  <Creation />
                </Suspense>
              }
            />
            <Route
              path="/sources"
              element={
                <SourcesView
                  sources={sources}
                  onCreate={create}
                  onDelete={deleteSource}
                  onReplace={replace}
                  freshnessDays={state.freshnessDays}
                  interfaceSounds={state.interfaceSounds}
                />
              }
            />
            <Route
              path="/alerts"
              element={
                <AlertsView
                  dashboards={state.dashboards}
                  onRecover={(dashboard, kind) =>
                    edit(dashboard, kind === "source" ? "upload" : "mapping")
                  }
                  onReviewSource={setSourceId}
                  onSaveReview={saveReview}
                  onManageAlert={manageAlert}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsView
                  theme={state.theme}
                  interfaceSounds={state.interfaceSounds}
                  onInterfaceSounds={(interfaceSounds) =>
                    patch({ interfaceSounds })
                  }
                  onTheme={(theme) => patch({ theme })}
                  onClear={() => {
                    if (clear()) navigate("/");
                  }}
                  storageMessage={storageMessage}
                  freshnessDays={state.freshnessDays}
                  onFreshnessChange={(days) =>
                    patch((latest) => ({
                      freshnessDays: days,
                      dashboards: latest.dashboards.map((dashboard) =>
                        refreshDashboardWarnings(dashboard, days),
                      ),
                    }))
                  }
                />
              }
            />
            <Route path="*" element={<MissingPage />} />
          </Routes>
        </Suspense>
        {storageMessage.startsWith("Saved") && (
          <footer className="workspace-status">
            <span role="status">{storageMessage}</span>
          </footer>
        )}
      </main>
      <div className="confirmation-region" role="status" aria-atomic="true">
        {confirmation && (
          <div className="confirmation-toast" key={confirmation.text}>
            <span>{confirmation.text}</span>
            {confirmation.undo && (
              <button
                className="text-button"
                ref={undoButton}
                onClick={() => {
                  const undo = confirmation.undo;
                  if (!undo) return;
                  const persisted = writeReview(
                    undo.dashboardId,
                    undo.key,
                    undo.prior,
                  );
                  setConfirmation({
                    text: persisted
                      ? "Alert restored."
                      : "Alert restored in this tab.",
                  });
                  requestAnimationFrame(focusHeading);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      {guideHelp && guideHelp.path === location.pathname && (
        <GuideHelp {...guideHelp} onClose={() => setGuideHelp(null)} />
      )}
      {source && (
        <Suspense fallback={null}>
          <SourceDetails
            source={source}
            freshnessDays={state.freshnessDays}
            onClose={() => setSourceId(null)}
          />
        </Suspense>
      )}
      {openingPhase !== null && (
        <DashboardProcessingDialog
          title={openingTitle}
          kind="generate"
          phase={openingPhase}
          onCancel={cancelOpening}
        />
      )}
      {deleteId && (
        <Sheet title="Delete this dashboard?" onClose={() => setDeleteId(null)}>
          <p>
            Its saved view and definitions will be removed from this browser.
            Sources used by other dashboards stay available.
          </p>
          <div className="actions">
            <button className="secondary" onClick={() => setDeleteId(null)}>
              Cancel
            </button>
            <button
              className="danger"
              onClick={() => {
                patch({
                  dashboards: state.dashboards.filter((d) => d.id !== deleteId),
                  editingDashboardId:
                    state.editingDashboardId === deleteId
                      ? null
                      : state.editingDashboardId,
                  pausedSetup:
                    state.pausedSetup?.editingDashboardId === deleteId
                      ? { ...state.pausedSetup, editingDashboardId: null }
                      : state.pausedSetup,
                  activeDashboardId:
                    state.activeDashboardId === deleteId
                      ? null
                      : state.activeDashboardId,
                });
                setDeleteId(null);
              }}
            >
              Delete dashboard
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
function DashboardRoute({
  onEdit,
  onUpdate,
  onReviewSource,
  onSaveReview,
  onRecordDecision,
  onManageAlert,
  onGuideHelp,
}: {
  onEdit: (d: Dashboard, step?: "context" | "upload" | "mapping") => void;
  onUpdate: (d: Dashboard) => void;
  onReviewSource: (id: string) => void;
  onSaveReview: (d: Dashboard, warning: Warning, review: WarningReview) => void;
  onRecordDecision: (d: Dashboard, entry: DecisionEntry) => void;
  onManageAlert: (d: Dashboard, warning: Warning, action: AlertAction) => void;
  onGuideHelp: (d: Dashboard, lesson: GuideLesson) => void;
}) {
  const { state } = useWorkspace();
  const { dashboardId } = useParams();
  const d = state.dashboards.find((x) => x.id === dashboardId);
  return d ? (
    <DashboardView
      key={d.id}
      dashboard={d}
      onEdit={() => onEdit(d)}
      onRecover={(kind) => onEdit(d, kind === "source" ? "upload" : "mapping")}
      onUpdate={onUpdate}
      freshnessDays={state.freshnessDays}
      onReviewSource={onReviewSource}
      onSaveReview={(warning, review) => onSaveReview(d, warning, review)}
      onRecordDecision={(entry) => onRecordDecision(d, entry)}
      onManageAlert={(warning, action) => onManageAlert(d, warning, action)}
      onGuideHelp={(lesson) => onGuideHelp(d, lesson)}
    />
  ) : (
    <MissingPage dashboard />
  );
}
