import { isRouteErrorResponse, useRouteError } from "react-router";

export function RouteErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error)) {
    return (
      <div className="container" style={{ padding: "2rem 0" }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Route Error {error.status}</h2>
          <p style={{ marginBottom: 0 }}>{error.statusText}</p>
        </div>
      </div>
    );
  }

  const message = error instanceof Error ? error.message : "Unknown error";

  return (
    <div className="container" style={{ padding: "2rem 0" }}>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
        <p style={{ marginBottom: 0 }}>{message}</p>
      </div>
    </div>
  );
}
