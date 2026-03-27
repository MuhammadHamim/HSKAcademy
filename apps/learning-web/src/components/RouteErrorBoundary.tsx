import { isRouteErrorResponse, useRouteError } from "react-router";

export function RouteErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error)) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="rounded-md border border-red-200 bg-red-50/70 p-5 shadow-sm sm:p-6">
          <h2 className="text-2xl font-black tracking-tight text-red-800">
            Route Error {error.status}
          </h2>
          <p className="mt-2 text-sm text-red-700/90">{error.statusText}</p>
        </div>
      </div>
    );
  }

  const message = error instanceof Error ? error.message : "Unknown error";

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="rounded-md border border-red-200 bg-red-50/70 p-5 shadow-sm sm:p-6">
        <h2 className="text-2xl font-black tracking-tight text-red-800">
          Something went wrong
        </h2>
        <p className="mt-2 text-sm text-red-700/90">{message}</p>
      </div>
    </div>
  );
}

