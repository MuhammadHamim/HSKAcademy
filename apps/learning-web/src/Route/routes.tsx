import { Suspense, type ReactNode } from "react";
import {
  Navigate,
  type RouteObject,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { RootLayout } from "@/layouts/RootLayout";
import {
  NotFoundPage,
  RouteErrorBoundary,
} from "@/components/RouteErrorBoundary";
import {
  PageSkeleton,
  type SkeletonVariant,
} from "@/components/loading/PageSkeleton";
import { courseLoader } from "@/pages/CoursePage.loader";
import { lessonLoader } from "@/pages/LessonPage.loader";
import { testPaperLoader } from "@/pages/TestPaperPage.loader";
import HomePage from "@/pages/HomePage";
import CoursesPage from "@/pages/CoursesPage";
import CoursePage from "@/pages/CoursePage";
import UpdatesPage from "@/pages/UpdatesPage";
import {
  LessonPage,
  TestPaperPage,
  ProfilePage,
  ProfileProgressPage,
  ProfileNotesPage,
  FeedbackPage,
  LoginPage,
  RegisterPage,
  FirebaseAuthActionPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  VocabularyListPage,
  VocabGymPage,
  VocabGymPracticePage,
  StoriesPage,
  StoryDetailPage,
  StoryReaderPage,
} from "@/Route/lazy-pages";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { requireLearnerAuth } from "@/features/auth/services/require-learner-auth";

function SuspenseWrapper({
  children,
  variant,
}: {
  children: ReactNode;
  variant: SkeletonVariant;
}) {
  return (
    <Suspense fallback={<PageSkeleton className="mt-4" variant={variant} />}>
      {children}
    </Suspense>
  );
}

const INITIAL_ROUTE_FALLBACK = <PageSkeleton className="mt-4" variant="home" />;

function shouldRevalidateLessonLoader({
  currentParams,
  nextParams,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (!defaultShouldRevalidate) {
    return false;
  }

  return (
    currentParams.courseSlug !== nextParams.courseSlug ||
    currentParams.lessonOrder !== nextParams.lessonOrder
  );
}

function shouldRevalidateTestPaperLoader({
  currentParams,
  nextParams,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (!defaultShouldRevalidate) {
    return false;
  }

  return (
    currentParams.courseSlug !== nextParams.courseSlug ||
    currentParams.testPaperKey !== nextParams.testPaperKey
  );
}

export const routes: RouteObject[] = [
  {
    path: "/login",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: (
      <SuspenseWrapper variant="home">
        <LoginPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/register",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: (
      <SuspenseWrapper variant="home">
        <RegisterPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/__/auth/action",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: (
      <SuspenseWrapper variant="home">
        <FirebaseAuthActionPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/login/forgot-password",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: (
      <SuspenseWrapper variant="home">
        <ForgotPasswordPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/login/reset-password",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: (
      <SuspenseWrapper variant="home">
        <ResetPasswordPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/",
    hydrateFallbackElement: INITIAL_ROUTE_FALLBACK,
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        index: true,
        element: (
          <SuspenseWrapper variant="home">
            <HomePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "courses",
        element: (
          <SuspenseWrapper variant="courses">
            <CoursesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "stories",
        element: (
          <SuspenseWrapper variant="courses">
            <StoriesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "stories/:hskLevel",
        element: (
          <SuspenseWrapper variant="courses">
            <StoriesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "stories/:hskLevel/:slug/:chapterSlug",
        loader: ({ request }) => requireLearnerAuth(request),
        element: (
          <SuspenseWrapper variant="lesson">
            <StoryReaderPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "stories/:hskLevel/:slug",
        element: (
          <SuspenseWrapper variant="course">
            <StoryDetailPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "profile",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="home" />
        ),
        element: (
          <SuspenseWrapper variant="home">
            <ProfilePage />
          </SuspenseWrapper>
        ),
        children: [
          {
            index: true,
            element: <Navigate to="/profile/progress" replace />,
          },
          {
            path: "progress",
            element: (
              <SuspenseWrapper variant="home">
                <ProfileProgressPage />
              </SuspenseWrapper>
            ),
          },
          {
            path: "notes",
            element: (
              <SuspenseWrapper variant="home">
                <ProfileNotesPage />
              </SuspenseWrapper>
            ),
          },
        ],
      },
      {
        path: "my-words",
        element: <Navigate to="/vocab-gym/my-words" replace />,
      },
      {
        path: "feedback",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="home" />
        ),
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="home">
              <FeedbackPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "updates",
        element: (
          <SuspenseWrapper variant="home">
            <UpdatesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "account",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="home" />
        ),
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="home">
              <ProfileProgressPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "realtime/vocabulary/:lessonId",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="lesson" />
        ),
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="lesson">
              <VocabularyListPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "vocab-gym/:gymTab?",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="home" />
        ),
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="home">
              <VocabGymPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "vocab-gym/practice/:practiceId",
        loader: ({ request }) => requireLearnerAuth(request),
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="home" />
        ),
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="home">
              <VocabGymPracticePage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "course/:courseSlug/:courseTab?",
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="course" />
        ),
        loader: courseLoader,
        element: (
          <SuspenseWrapper variant="course">
            <CoursePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "course/:courseSlug/lesson/:lessonOrder/:lessonTab?/:exerciseSection?",
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="lesson" />
        ),
        loader: lessonLoader,
        shouldRevalidate: shouldRevalidateLessonLoader,
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="lesson">
              <LessonPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "course/:courseSlug/test-paper/:testPaperKey/:exerciseSection?",
        hydrateFallbackElement: (
          <PageSkeleton className="mt-4" variant="lesson" />
        ),
        loader: testPaperLoader,
        shouldRevalidate: shouldRevalidateTestPaperLoader,
        element: (
          <ProtectedRoute>
            <SuspenseWrapper variant="lesson">
              <TestPaperPage />
            </SuspenseWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: "*",
        element: <NotFoundPage />,
      },
    ],
  },
];
