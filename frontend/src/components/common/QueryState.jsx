import { message } from "../../services/api";

export function QueryState({ query, children }) {
  if (query.isPending)
    return (
      <p className="panel" role="status">
        Loading…
      </p>
    );
  if (query.isError)
    return (
      <p className="panel error" role="alert">
        {message(query.error)}
      </p>
    );
  return children(query.data);
}
