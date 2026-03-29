import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { AdminLayout } from "@/layouts/AdminLayout";
import LoginPage from "@/pages/LoginPage";
import CurriculumPage from "@/pages/CurriculumPage";
import CoursesPage from "@/pages/CoursesPage";
import LessonsPage from "@/pages/LessonsPage";
import ReadingsPage from "@/pages/ReadingsPage";
import GrammarPage from "@/pages/GrammarPage";
import VocabularyPage from "@/pages/VocabularyPage";
import ExercisesPage from "@/pages/ExercisesPage";
import UsersPage from "@/pages/UsersPage";
import { AdminToastViewport } from "@/components/ui/AdminToastViewport";

const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: <ProtectedRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <Navigate to="/curriculum" replace />,
          },
          {
            path: "/curriculum",
            element: <CurriculumPage />,
          },
          {
            path: "/courses",
            element: <CoursesPage />,
          },
          {
            path: "/lessons",
            element: <LessonsPage />,
          },
          {
            path: "/readings",
            element: <ReadingsPage />,
          },
          {
            path: "/grammar",
            element: <GrammarPage />,
          },
          {
            path: "/vocabulary",
            element: <VocabularyPage />,
          },
          {
            path: "/exercises",
            element: <ExercisesPage />,
          },
          {
            path: "/users",
            element: <UsersPage />,
          },
        ],
      },
    ],
  },
]);

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      <AdminToastViewport />
    </>
  );
}
