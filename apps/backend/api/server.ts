// Vercel serverless entry point.
// Use lazy import so bootstrap errors return JSON instead of invocation failure.
let appPromise: Promise<(req: unknown, res: unknown) => unknown> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = import("../dist/server.js").then(
      (module) => module.default as (req: unknown, res: unknown) => unknown,
    );
  }

  return appPromise;
}

export default async function handler(req: unknown, res: any) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (error) {
    const errorMessage =
      process.env.NODE_ENV === "production"
        ? "Backend bootstrap failed. Check runtime environment variables and logs."
        : error instanceof Error
          ? error.message
          : String(error);

    console.error("Backend bootstrap error", error);

    if (res && typeof res.status === "function") {
      res.status(500).json({
        success: false,
        message: "Backend bootstrap failed",
        errorSources: [{ path: "", message: errorMessage }],
      });
      return;
    }

    throw error;
  }
}
