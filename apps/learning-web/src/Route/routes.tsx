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
