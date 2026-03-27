import { isRouteErrorResponse, useRouteError } from "react-router";

export function RouteErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error)) {
    return (
      <div className="m-4 rounded-md border border-destructive/30 bg-destructive/10 p-4">
        <h2 className="text-lg font-bold text-destructive">
          Route Error {error.status}
        </h2>
        <p className="mt-1 text-sm text-destructive/90">{error.statusText}</p>
      </div>
    );
  }

  const message = error instanceof Error ? error.message : "Unknown error";

  return (
    <div className="m-4 rounded-md border border-destructive/30 bg-destructive/10 p-4">
      <h2 className="text-lg font-bold text-destructive">
        Something went wrong
      </h2>
      <p className="mt-1 text-sm text-destructive/90">{message}</p>
    </div>
  );
}
