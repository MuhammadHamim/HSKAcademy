import { createBrowserRouter } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { RoleGate } from "@/components/auth/RoleGate";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { MarketplacePage } from "@/pages/MarketplacePage";
import { ProductDetailPage } from "@/pages/ProductDetailPage";
import { MessagesPage } from "@/pages/MessagesPage";
import { CreateListingPage } from "@/pages/CreateListingPage";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/register",
    element: <RegisterPage />,
  },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <MarketplacePage /> },
      {
        path: "sell",
        element: (
          <RequireAuth>
            <CreateListingPage />
          </RequireAuth>
        ),
      },
      { path: "products/:productId", element: <ProductDetailPage /> },
      {
        path: "messages",
        element: (
          <RequireAuth>
            <MessagesPage />
          </RequireAuth>
        ),
      },
      {
        path: "admin",
        element: (
          <RoleGate role="admin">
            <AdminDashboardPage />
          </RoleGate>
        ),
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
