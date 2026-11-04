import { lazy } from "react";

export const LessonPage = lazy(() => import("@/pages/LessonPage"));
export const TestPaperPage = lazy(() => import("@/pages/TestPaperPage"));
export const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
export const ProfileProgressPage = lazy(
  () => import("@/pages/ProfileProgressPage"),
);
export const ProfileNotesPage = lazy(() => import("@/pages/ProfileNotesPage"));
export const FeedbackPage = lazy(() => import("@/pages/FeedbackPage"));
export const LoginPage = lazy(() => import("@/pages/LoginPage"));
export const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
export const FirebaseAuthActionPage = lazy(
  () => import("@/pages/FirebaseAuthActionPage"),
);
export const ForgotPasswordPage = lazy(
  () => import("@/pages/ForgotPasswordPage"),
);
export const ResetPasswordPage = lazy(
  () => import("@/pages/ResetPasswordPage"),
);
export const VocabularyListPage = lazy(
  () => import("@/pages/VocabularyListPage"),
);
export const VocabGymPage = lazy(() => import("@/pages/VocabGymPage"));
export const VocabGymPracticePage = lazy(
  () => import("@/pages/VocabGymPracticePage"),
);
export const StoriesPage = lazy(() => import("@/pages/StoriesPage"));
export const StoryDetailPage = lazy(() => import("@/pages/StoryDetailPage"));
export const StoryReaderPage = lazy(() => import("@/pages/StoryReaderPage"));
