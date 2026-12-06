import { RefreshCw } from "lucide-react";
import { message } from "../../services/api";

export function QueryState({
  query,
  loading = null,
  errorTitle = "Could not load this section",
  children,
}) {
  if (query.isPending) {
    return (
      loading ?? (
        <div className="panel loading-panel" role="status" aria-live="polite">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
          <span className="sr-only">Loading…</span>
        </div>
      )
    );
  }
  if (query.isError) {
    return (
      <div className="panel error-panel" role="alert">
        <div>
          <p className="error-title">{errorTitle}</p>
          <p className="error">{message(query.error)}</p>
        </div>
        {typeof query.refetch === "function" && (
          <button
            type="button"
            className="button"
            onClick={() => query.refetch()}
          >
            <RefreshCw size={15} /> Try again
          </button>
        )}
      </div>
    );
  }
  return children(query.data);
}
