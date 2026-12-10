import { Icon } from "./Icon";
import type { AlertAction } from "../domain/warningReviews";

export function AlertActions({
  resolved,
  onAction,
}: {
  resolved: boolean;
  onAction: (action: AlertAction) => void;
}) {
  return (
    <>
      <button
        className="text-button alert-resolve"
        onClick={() => onAction(resolved ? "reopen" : "resolve")}
      >
        {resolved ? (
          <Icon name="arrow" size={16} />
        ) : (
          <Icon name="check" size={16} />
        )}
        {resolved ? "Reopen alert" : "Resolve alert"}
      </button>
      <button
        className="text-button quiet-danger"
        onClick={() => onAction("delete")}
      >
        <Icon name="trash" size={16} /> Delete alert
      </button>
    </>
  );
}
