import { Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { RootLayout } from "@/layouts/RootLayout";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { coursesLoader } from "@/pages/CoursesPage.loader";
import { courseLoader } from "@/pages/CoursePage.loader";
import { lessonLoader } from "@/pages/LessonPage.loader";
import {
  HomePage,
  CoursesPage,
  CoursePage,
  LessonPage,
} from "@/Route/lazy-pages";

function SuspenseWrapper({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="card" style={{ marginTop: "1rem" }}>
          Loading...
        </div>
      }
    >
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
          <SuspenseWrapper>
            <HomePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "courses",
        loader: coursesLoader,
        element: (
          <SuspenseWrapper>
            <CoursesPage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "course/:courseSlug",
        loader: courseLoader,
        element: (
          <SuspenseWrapper>
            <CoursePage />
          </SuspenseWrapper>
        ),
      },
      {
        path: "course/:courseSlug/lesson/:lessonOrder",
        loader: lessonLoader,
        element: (
          <SuspenseWrapper>
            <LessonPage />
          </SuspenseWrapper>
        ),
      },
    ],
  },
];
