import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "@/Route/routes";

const router = createBrowserRouter(routes);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
