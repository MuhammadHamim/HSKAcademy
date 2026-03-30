import { useEffect, useRef } from "react";
import { GenericForm, SelectField } from "@repo/forms";
import { useFormContext, useWatch } from "react-hook-form";
import { Link } from "react-router";
import { z } from "zod";
import type { SelectOption } from "@/features/content/shared/helpers";

type ScopeSelectorCardProps = {
  title: string;
  description: string;
  courseOptions: SelectOption[];
  lessonOptions: SelectOption[];
  readingOptions?: SelectOption[];
  initialCourseId: string;
  initialLessonId: string;
  initialReadingId?: string;
  includeReading?: boolean;
  courseCreatePath?: string;
  lessonCreatePath?: string;
  readingCreatePath?: string;
  showQuickAddActions?: boolean;
  onCourseChange?: (courseId: string) => void;
  onLessonChange?: (lessonId: string) => void;
  onReadingChange?: (readingId: string) => void;
  onApply: (scope: {
    course: string;
    lesson: string;
    reading?: string;
  }) => void;
};

const scopeSchema = z.object({
  course: z.string().min(1, "Course is required"),
  lesson: z.string().min(1, "Lesson is required"),
  reading: z.string().optional(),
});

type ScopeValues = z.infer<typeof scopeSchema>;

type ScopeAutoApplyProps = {
  includeReading: boolean;
  lessonOptions: SelectOption[];
  readingOptions: SelectOption[];
  onApply: ScopeSelectorCardProps["onApply"];
};

type ScopeFieldGridProps = {
  includeReading: boolean;
  courseOptions: SelectOption[];
  lessonOptions: SelectOption[];
  readingOptions: SelectOption[];
};

function ScopeAutoApply({
  includeReading,
  lessonOptions,
  readingOptions,
  onApply,
}: ScopeAutoApplyProps) {
  const course = useWatch<ScopeValues>({ name: "course" }) ?? "";
  const lesson = useWatch<ScopeValues>({ name: "lesson" }) ?? "";
  const reading = useWatch<ScopeValues>({ name: "reading" }) ?? "";

  const lastAppliedKeyRef = useRef("");

  useEffect(() => {
    const nextCourse = String(course).trim();
    const nextLesson = String(lesson).trim();
    const nextReading = String(reading).trim();

    if (!nextCourse || !nextLesson) {
      return;
    }

    if (!lessonOptions.some((option) => option.value === nextLesson)) {
      return;
    }

    if (
      includeReading &&
      nextReading &&
      !readingOptions.some((option) => option.value === nextReading)
    ) {
      return;
    }

    const nextKey = includeReading
      ? `${nextCourse}::${nextLesson}::${nextReading}`
      : `${nextCourse}::${nextLesson}`;

    if (lastAppliedKeyRef.current === nextKey) {
      return;
    }

    lastAppliedKeyRef.current = nextKey;
    onApply({
      course: nextCourse,
      lesson: nextLesson,
      ...(includeReading ? { reading: nextReading || undefined } : {}),
    });
  }, [
    course,
    includeReading,
    lesson,
    lessonOptions,
    onApply,
    reading,
    readingOptions,
  ]);

  return null;
}

function ScopeFieldGrid({
  includeReading,
  courseOptions,
  lessonOptions,
  readingOptions,
}: ScopeFieldGridProps) {
  const course = String(useWatch<ScopeValues>({ name: "course" }) ?? "");
  const lesson = String(useWatch<ScopeValues>({ name: "lesson" }) ?? "");

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <SelectField<ScopeValues>
        name="course"
        label="Course"
        options={courseOptions}
        placeholder="Select course"
      />
      <SelectField<ScopeValues>
        name="lesson"
        label="Lesson"
        options={lessonOptions}
        placeholder={course ? "Select lesson" : "Select course first"}
        disabled={!course}
      />
      {includeReading ? (
        <SelectField<ScopeValues>
          name="reading"
          label="Reading"
          options={readingOptions}
          placeholder={lesson ? "All readings" : "Select lesson first"}
          disabled={!lesson}
        />
      ) : null}
    </div>
  );
}

type ScopeCascadingSyncProps = {
  includeReading: boolean;
  lessonOptions: SelectOption[];
  readingOptions: SelectOption[];
  onCourseChange?: ScopeSelectorCardProps["onCourseChange"];
  onLessonChange?: ScopeSelectorCardProps["onLessonChange"];
  onReadingChange?: ScopeSelectorCardProps["onReadingChange"];
};

function ScopeCascadingSync({
  includeReading,
  lessonOptions,
  readingOptions,
  onCourseChange,
  onLessonChange,
  onReadingChange,
}: ScopeCascadingSyncProps) {
  const { setValue } = useFormContext<ScopeValues>();
  const course = String(useWatch<ScopeValues>({ name: "course" }) ?? "");
  const lesson = String(useWatch<ScopeValues>({ name: "lesson" }) ?? "");
  const reading = String(useWatch<ScopeValues>({ name: "reading" }) ?? "");

  const lastCourseRef = useRef(course);
  const lastLessonRef = useRef(lesson);
  const lastReadingRef = useRef(reading);

  useEffect(() => {
    if (lastCourseRef.current !== course) {
      onCourseChange?.(course);

      if (lesson) {
        setValue("lesson", "", {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        });
      }

      if (includeReading && reading) {
        setValue("reading", "", {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: false,
        });
      }

      lastCourseRef.current = course;
    }
  }, [course, includeReading, lesson, onCourseChange, reading, setValue]);

  useEffect(() => {
    if (lesson && !lessonOptions.some((option) => option.value === lesson)) {
      setValue("lesson", "", {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      return;
    }

    if (lastLessonRef.current !== lesson) {
      onLessonChange?.(lesson);

      if (includeReading && reading) {
        setValue("reading", "", {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: false,
        });
      }

      lastLessonRef.current = lesson;
    }
  }, [
    includeReading,
    lesson,
    lessonOptions,
    onLessonChange,
    reading,
    setValue,
  ]);

  useEffect(() => {
    if (!includeReading) {
      return;
    }

    if (reading && !readingOptions.some((option) => option.value === reading)) {
      setValue("reading", "", {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: false,
      });
      return;
    }

    if (lastReadingRef.current !== reading) {
      onReadingChange?.(reading);
      lastReadingRef.current = reading;
    }
  }, [includeReading, onReadingChange, reading, readingOptions, setValue]);

  return null;
}

export function ScopeSelectorCard({
  title,
  description,
  courseOptions,
  lessonOptions,
  readingOptions = [],
  initialCourseId,
  initialLessonId,
  initialReadingId = "",
  includeReading = false,
  courseCreatePath = "/courses",
  lessonCreatePath = "/lessons",
  readingCreatePath = "/readings",
  showQuickAddActions = true,
  onCourseChange,
  onLessonChange,
  onReadingChange,
  onApply,
}: ScopeSelectorCardProps) {
  return (
    <div className="admin-card space-y-4">
      <div>
        <h3 className="text-base font-bold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <GenericForm<ScopeValues>
        schema={scopeSchema}
        initialValues={{
          course: initialCourseId,
          lesson: initialLessonId,
          reading: initialReadingId,
        }}
        onSubmit={async () => {
          // Scope now auto-applies when course/lesson changes.
        }}
      >
        <ScopeAutoApply
          includeReading={includeReading}
          lessonOptions={lessonOptions}
          readingOptions={readingOptions}
          onApply={onApply}
        />
        <ScopeCascadingSync
          includeReading={includeReading}
          lessonOptions={lessonOptions}
          readingOptions={readingOptions}
          onCourseChange={onCourseChange}
          onLessonChange={onLessonChange}
          onReadingChange={onReadingChange}
        />

        {showQuickAddActions ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-muted/20 p-2 text-xs">
            <span className="text-muted-foreground">Need a new item?</span>
            <Link to={courseCreatePath} className="admin-button h-8 px-2">
              Add Course
            </Link>
            <Link to={lessonCreatePath} className="admin-button h-8 px-2">
              Add Lesson
            </Link>
            {includeReading ? (
              <Link to={readingCreatePath} className="admin-button h-8 px-2">
                Add Reading
              </Link>
            ) : null}
          </div>
        ) : null}

        <ScopeFieldGrid
          includeReading={includeReading}
          courseOptions={courseOptions}
          lessonOptions={lessonOptions}
          readingOptions={readingOptions}
        />
        <p className="text-xs text-muted-foreground">
          Select course first, then lesson. Scope applies automatically when
          both are selected.
        </p>
      </GenericForm>
    </div>
  );
}
