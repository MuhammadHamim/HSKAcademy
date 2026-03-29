import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "@/Route/routes";
import { LearnerToastViewport } from "@/components/ui/LearnerToastViewport";

const router = createBrowserRouter(routes);

export function AppRouter() {
  return (
    <>
      <RouterProvider router={router} />
      <LearnerToastViewport />
    </>
  );
}
