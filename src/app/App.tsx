import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import {
  NavLink,
  Navigate,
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
  withSampleData,
} from "./workflow";
import type {
  Dashboard,
  Draft,
  GuideLesson,
  SampleScenario,
  Warning,
  WarningReview,
} from "../domain/models";
import { getWarningReview, warningReviewKey } from "../domain/warningReviews";
import { parseFile, createDataSource } from "../infrastructure/parsers";
import { Overview } from "../features/Overview";
import { GuideHelp, QuickGuide } from "../features/QuickGuide";
import { DashboardView } from "../features/DashboardView";
import {
  AlertsView,
  SettingsView,
  SourceDetails,
  SourcesView,
} from "../features/Management";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { dashboardReview } from "../domain/dashboardReview";
import {
  playInterfaceSound,
  prepareInterfaceSound,
} from "../infrastructure/interfaceSound";

const Creation = lazy(() => import("../features/Creation"));
export default function App() {
  const { state, patch, persistPatch, storageMessage, clear, blocked } =
    useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{ text: string } | null>(
    null,
  );
  const [guideHelp, setGuideHelp] = useState<{
    lesson: GuideLesson;
    scenario: SampleScenario;
    path: string;
  } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  useLayoutEffect(() => {
    if (!location.pathname.startsWith("/onboarding/")) window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    if (!confirmation) return;
    const timer = window.setTimeout(() => setConfirmation(null), 4200);
    return () => window.clearTimeout(timer);
  }, [confirmation]);
  useEffect(() => {
    setGuideHelp((help) => (help?.path === location.pathname ? help : null));
  }, [location.pathname]);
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
    patch({
      dashboards: [...state.dashboards, dashboard],
      activeDashboardId: dashboard.id,
    });
    navigate(`/dashboards/${dashboard.id}`);
  };
  const openSample = (scenario: SampleScenario) => {
    const sample = withSampleData(newDraft(scenario));
    saveAndOpen(
      buildDashboard(
        { ...sample, mappings: confirmFields(sample.mappings) },
        undefined,
        undefined,
        state.freshnessDays,
      ),
    );
  };
  const saveReview = (
    dashboard: Dashboard,
    warning: Warning,
    review: WarningReview,
  ) => {
    const key = warningReviewKey(dashboard, warning);
    const persisted = persistPatch({
      dashboards: state.dashboards.map((saved) => {
        if (saved.id !== dashboard.id) return saved;
        const warningReviews = { ...saved.warningReviews };
        if (review.note || review.reviewedAt) warningReviews[key] = review;
        else delete warningReviews[key];
        return { ...saved, warningReviews };
      }),
    });
    setConfirmation({
      text: persisted
        ? "Follow-up saved."
        : "Follow-up kept in this tab. The browser could not save it.",
    });
    if (persisted && state.interfaceSounds) void playInterfaceSound();
  };
  const update = (d: Dashboard) => {
    try {
      const built = buildDashboard(d, d.name, d, state.freshnessDays);
      patch({
        dashboards: state.dashboards.map((x) => (x.id === d.id ? built : x)),
      });
    } catch {
      setNotice(
        "Could not update this view. Check periods and mappings. Your saved dashboard is unchanged.",
      );
    }
  };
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
  const replace = async (id: string, file: File) => {
    if (state.interfaceSounds) prepareInterfaceSound();
    const parsed = await parseFile(file);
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
  const count = state.dashboards.reduce((n, d) => {
    const { issue, warnings } = dashboardReview(d);
    return (
      n +
      Number(Boolean(issue)) +
      warnings.filter((warning) => !getWarningReview(d, warning)?.reviewedAt)
        .length
    );
  }, 0);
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
          ].map(([path, icon, label]) => (
            <NavLink
              key={path}
              to={path}
              end={path === "/"}
              className={({ isActive }) =>
                isActive ||
                (path === "/" && location.pathname.startsWith("/dashboards/"))
                  ? "active"
                  : ""
              }
            >
              <span className="nav-icon">
                <Icon name={icon as "grid"} />
                {path === "/alerts" && count > 0 && (
                  <span className="nav-count">{count}</span>
                )}
              </span>
              <span>{label}</span>
            </NavLink>
          ))}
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
      <main id="main" className="content" tabIndex={-1}>
        {!online && (
          <p role="status" className="notice">
            You are offline. Local calculations and saved data still work in
            this loaded app. Reloading requires access to the static app.
          </p>
        )}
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
        <Routes>
          <Route
            path="/"
            element={
              <Overview
                guide={<QuickGuide onOpenPractice={saveAndOpen} />}
                dashboards={state.dashboards}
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
            path="/dashboards/:dashboardId/edit"
            element={<Navigate to="/" replace />}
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
              />
            }
          />
          <Route
            path="/settings"
            element={
              <>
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
                />
                <label className="field freshness-setting">
                  Outdated-source threshold (days)
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={state.freshnessDays}
                    onChange={(e) => {
                      const days = Number(e.target.value);
                      if (Number.isInteger(days) && days >= 1 && days <= 3650)
                        patch({
                          freshnessDays: days,
                          dashboards: state.dashboards.map((d) =>
                            buildDashboard(d, d.name, d, days),
                          ),
                        });
                    }}
                  />
                </label>
              </>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {storageMessage.startsWith("Saved") && (
          <p className="workspace-status" role="status">
            {storageMessage}
          </p>
        )}
      </main>
      <div className="confirmation-region" role="status" aria-atomic="true">
        {confirmation && (
          <p className="confirmation-toast" key={confirmation.text}>
            {confirmation.text}
          </p>
        )}
      </div>
      {guideHelp && guideHelp.path === location.pathname && (
        <GuideHelp {...guideHelp} onClose={() => setGuideHelp(null)} />
      )}
      {source && (
        <SourceDetails source={source} onClose={() => setSourceId(null)} />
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
  onGuideHelp,
}: {
  onEdit: (d: Dashboard, step?: "context" | "upload" | "mapping") => void;
  onUpdate: (d: Dashboard) => void;
  onReviewSource: (id: string) => void;
  onSaveReview: (d: Dashboard, warning: Warning, review: WarningReview) => void;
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
      onReviewSource={onReviewSource}
      onSaveReview={(warning, review) => onSaveReview(d, warning, review)}
      onGuideHelp={(lesson) => onGuideHelp(d, lesson)}
    />
  ) : (
    <Navigate to="/" replace />
  );
}
