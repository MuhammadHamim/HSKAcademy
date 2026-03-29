import { Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { RootLayout } from "@/layouts/RootLayout";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import {
  PageSkeleton,
  type SkeletonVariant,
} from "@/components/loading/PageSkeleton";
import { coursesLoader } from "@/pages/CoursesPage.loader";
import { courseLoader } from "@/pages/CoursePage.loader";
import { lessonLoader } from "@/pages/LessonPage.loader";
import {
  HomePage,
  CoursesPage,
  CoursePage,
  LessonPage,
  ProfilePage,
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "@/Route/lazy-pages";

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

export const routes: RouteObject[] = [
  {
    path: "/login",
    element: (
      <SuspenseWrapper variant="home">
        <LoginPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/register",
    element: (
      <SuspenseWrapper variant="home">
        <RegisterPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/forgot-password",
    element: (
      <SuspenseWrapper variant="home">
        <ForgotPasswordPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/reset-password",
    element: (
      <SuspenseWrapper variant="home">
        <ResetPasswordPage />
      </SuspenseWrapper>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/",
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        index: true,
        loader: coursesLoader,
        element: (
          <SuspenseWrapper variant="home">
            <HomePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "courses",
        loader: coursesLoader,
        element: (
          <SuspenseWrapper variant="courses">
            <CoursesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "profile",
        element: (
          <SuspenseWrapper variant="home">
            <ProfilePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "course/:courseSlug",
        loader: courseLoader,
        element: (
          <SuspenseWrapper variant="course">
            <CoursePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "course/:courseSlug/lesson/:lessonOrder",
        loader: lessonLoader,
        element: (
          <SuspenseWrapper variant="lesson">
            <LessonPage />
          </SuspenseWrapper>
        ),
      },
    ],
  },
];
