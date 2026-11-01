import { Suspense, lazy, type ReactNode } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";

const ProtectedRoute = lazy(async () => {
  const module = await import("@/components/ProtectedRoute");
  return { default: module.ProtectedRoute };
});

const AdminLayout = lazy(async () => {
  const module = await import("@/layouts/AdminLayout");
  return { default: module.AdminLayout };
});

const LoginPage = lazy(() => import("@/pages/LoginPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage"));
const CurriculumPage = lazy(() => import("@/pages/CurriculumPage"));
const CoursesPage = lazy(() => import("@/pages/CoursesPage"));
const LessonsPage = lazy(() => import("@/pages/LessonsPage"));
const LessonsAudioPage = lazy(() => import("@/pages/LessonsAudioPage"));
const ReadingsPage = lazy(() => import("@/pages/ReadingsPage"));
const ReadingsAudioPage = lazy(() => import("@/pages/ReadingsAudioPage"));
const GrammarPage = lazy(() => import("@/pages/GrammarPage"));
const VocabularyPage = lazy(() => import("@/pages/VocabularyPage"));
const VocabularyExportPage = lazy(
  () => import("@/pages/VocabularyExportPage"),
);
const ExercisesPage = lazy(() => import("@/pages/ExercisesPage"));
const TestPapersPage = lazy(() => import("@/pages/TestPapersPage"));
const UsersPage = lazy(() => import("@/pages/UsersPage"));
const FeedbackPage = lazy(() => import("@/pages/FeedbackPage"));
const ActivityPage = lazy(() => import("@/pages/ActivityPage"));
const AnnouncementsPage = lazy(() => import("@/pages/AnnouncementsPage"));
const StoriesPage = lazy(() => import("@/pages/StoriesPage"));

function RouteLoadingFallback() {
  return (
    <div className="p-6">
      <div className="flex items-center gap-3 rounded-md border border-border/60 bg-card/80 p-4 shadow-sm">
        <span
          aria-hidden
          className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
        />
        <span className="text-sm font-medium text-muted-foreground">
          Loading page...
        </span>
      </div>
    </div>
  );
}

function withSuspense(page: ReactNode) {
  return <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>;
}

const router = createBrowserRouter([
  {
    path: "/login",
    element: withSuspense(<LoginPage />),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/login/forgot-password",
    element: withSuspense(<ForgotPasswordPage />),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/login/reset-password",
    element: withSuspense(<ResetPasswordPage />),
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: withSuspense(<ProtectedRoute />),
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: withSuspense(<AdminLayout />),
        children: [
          {
            index: true,
            element: <Navigate to="/curriculum" replace />,
          },
          {
            path: "/curriculum",
            element: withSuspense(<CurriculumPage />),
          },
          {
            path: "/courses",
            element: withSuspense(<CoursesPage />),
          },
          {
            path: "/lessons",
            element: withSuspense(<LessonsPage />),
          },
          {
            path: "/lessons/audio",
            element: withSuspense(<LessonsAudioPage />),
          },
          {
            path: "/readings",
            element: withSuspense(<ReadingsPage />),
          },
          {
            path: "/stories",
            element: withSuspense(<StoriesPage />),
          },
          {
            path: "/readings/audio",
            element: withSuspense(<ReadingsAudioPage />),
          },
          {
            path: "/grammar",
            element: withSuspense(<GrammarPage />),
          },
          {
            path: "/vocabulary",
            element: withSuspense(<VocabularyPage />),
          },
          {
            path: "/vocabulary/export",
            element: withSuspense(<VocabularyExportPage />),
          },
          {
            path: "/exercises",
            element: withSuspense(<ExercisesPage />),
          },
          {
            path: "/test-papers",
            element: withSuspense(<TestPapersPage />),
          },
          {
            path: "/users",
            element: withSuspense(<UsersPage />),
          },
          {
            path: "/feedback",
            element: withSuspense(<FeedbackPage />),
          },
          {
            path: "/activity",
            element: withSuspense(<ActivityPage />),
          },
          {
            path: "/announcements",
            element: withSuspense(<AnnouncementsPage />),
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
      <Toaster
        richColors
        closeButton
        position="top-center"
        toastOptions={{
          classNames: {
            toast: "admin-sonner-toast",
            description: "admin-sonner-description",
            success: "admin-sonner-success",
            error: "admin-sonner-error",
            info: "admin-sonner-info",
            warning: "admin-sonner-warning",
            loading: "admin-sonner-loading",
            default: "admin-sonner-default",
            loader: "admin-sonner-loader",
          },
        }}
      />
    </>
  );
}
