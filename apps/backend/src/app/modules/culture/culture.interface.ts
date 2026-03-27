export type CultureStatus = "placeholder" | "ready";

export interface ILessonCultureResponse {
  lessonId: string;
  status: CultureStatus;
  title: string;
  body: string;
  relatedTopics: string[];
  generatedAt?: string;
}
