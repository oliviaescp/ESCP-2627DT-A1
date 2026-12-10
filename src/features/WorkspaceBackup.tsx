import { useState } from "react";
import { useWorkspace, type Workspace } from "../app/Workspace";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { downloadFile } from "../infrastructure/download";
import {
  MAX_BACKUP_BYTES,
  readWorkspaceBackup,
  writeWorkspaceBackup,
} from "../infrastructure/persistence";
import { workspaceSchema } from "../infrastructure/schema";

export function WorkspaceBackup() {
  const { state, restore } = useWorkspace();
  const [backup, setBackup] = useState<{
    name: string;
    workspace: Workspace;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function download() {
    setError("");
    try {
      downloadFile(
        `daishi-workspace-${new Date().toISOString().slice(0, 10)}.json`,
        writeWorkspaceBackup(state, workspaceSchema),
        "application/json",
      );
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "The backup could not be downloaded.",
      );
    }
  }

  async function open(file: File) {
    setError("");
    setBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES)
        throw new Error(
          "This backup is larger than 16 MB. Choose a smaller dAIshi backup.",
        );
      const workspace = readWorkspaceBackup(await file.text(), workspaceSchema);
      setBackup({ name: file.name, workspace });
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "The backup could not be read.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="stack workspace-backup"
      aria-labelledby="workspace-backup-title"
    >
      <h3 id="workspace-backup-title">Backup and restore</h3>
      <p>
        Save a copy of your dashboards, uploaded rows, and follow-ups to move
        them to another browser or recover them later.
      </p>
      <div className="actions">
        <button className="secondary" onClick={download}>
          <Icon name="download" /> Download backup
        </button>
        <label className="backup-picker">
          Restore backup
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(event) => {
              const [file] = event.currentTarget.files ?? [];
              event.currentTarget.value = "";
              if (file) void open(file);
            }}
          />
        </label>
      </div>
      {busy && <p role="status">Checking the backup…</p>}
      {error && !backup && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {backup && (
        <Sheet
          title="Restore this workspace?"
          onClose={() => {
            setBackup(null);
            setError("");
          }}
          footer={
            <div className="actions">
              <button
                className="secondary"
                onClick={() => {
                  setBackup(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  const message = restore(backup.workspace);
                  if (message) setError(message);
                  else {
                    setBackup(null);
                    setError("");
                  }
                }}
              >
                Replace local workspace
              </button>
            </div>
          }
        >
          <p>
            <strong>{backup.name}</strong> contains{" "}
            {backup.workspace.dashboards.length}{" "}
            {backup.workspace.dashboards.length === 1
              ? "dashboard"
              : "dashboards"}
            {backup.workspace.draft ? " and an unfinished setup" : ""}.
          </p>
          <p>
            Restoring replaces the dashboards, settings and unfinished setup in
            this browser.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Sheet>
      )}
    </section>
  );
}
