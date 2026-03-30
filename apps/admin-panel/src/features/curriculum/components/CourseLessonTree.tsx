import type { ICourse, ILesson } from "@repo/types";
import { AdminCard } from "@/components/admin/PageScaffold";
import { ScrollArea } from "@/components/ui/scroll-area";

type CourseLessonTreeProps = {
  courses: ICourse[];
  lessons: ILesson[];
  selectedCourseId: string;
  selectedLessonId: string;
  onSelectCourse: (courseId: string) => void;
  onSelectLesson: (lessonId: string) => void;
};

export function CourseLessonTree({
  courses,
  lessons,
  selectedCourseId,
  selectedLessonId,
  onSelectCourse,
  onSelectLesson,
}: CourseLessonTreeProps) {
  return (
    <div className="space-y-4">
      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-foreground">Courses</h3>
          <span className="admin-pill">{courses.length} total</span>
        </div>

        {courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">No courses found.</p>
        ) : (
          <ScrollArea className="h-56 pr-3 sm:h-64">
            <div className="space-y-2">
              {courses.map((course) => {
                const isActive = course._id === selectedCourseId;

                return (
                  <button
                    key={course._id}
                    type="button"
                    className={[
                      "w-full rounded-md border px-3 py-2 text-left transition-all",
                      isActive
                        ? "border-primary/30 bg-primary/10"
                        : "border-border/60 bg-card/60 hover:border-border hover:bg-muted/20",
                    ].join(" ")}
                    onClick={() => onSelectCourse(course._id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <strong className="min-w-0 flex-1 wrap-break-word pr-2 text-sm leading-snug text-foreground">
                        {course.titleEn}
                      </strong>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        HSK {course.level}
                      </span>
                    </div>
                    <div className="wrap-break-word text-xs text-muted-foreground">
                      {course.slug} •{" "}
                      {course.isPublished ? "Published" : "Draft"}
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </AdminCard>

      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-foreground">Lessons</h3>
          <span className="admin-pill">{lessons.length} in course</span>
        </div>

        {!selectedCourseId ? (
          <p className="text-sm text-muted-foreground">
            Select a course to browse and manage lesson content.
          </p>
        ) : lessons.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This course has no lessons yet.
          </p>
        ) : (
          <ScrollArea className="h-60 pr-3 sm:h-72">
            <div className="space-y-2">
              {lessons.map((lesson) => {
                const isActive = lesson._id === selectedLessonId;

                return (
                  <button
                    key={lesson._id}
                    type="button"
                    className={[
                      "w-full rounded-md border px-3 py-2 text-left transition-all",
                      isActive
                        ? "border-primary/30 bg-primary/10"
                        : "border-border/60 bg-card/60 hover:border-border hover:bg-muted/20",
                    ].join(" ")}
                    onClick={() => onSelectLesson(lesson._id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <strong className="min-w-0 flex-1 wrap-break-word pr-2 text-sm leading-snug text-foreground">
                        #{lesson.order} {lesson.titleEn}
                      </strong>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {lesson.type}
                      </span>
                    </div>
                    <div className="wrap-break-word text-xs text-muted-foreground">
                      {lesson.slug} •{" "}
                      {lesson.isPublished ? "Published" : "Draft"}
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </AdminCard>
    </div>
  );
}
