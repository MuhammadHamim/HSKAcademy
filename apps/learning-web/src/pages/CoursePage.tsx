import { Link, useLoaderData } from "react-router";
import type { ICourse, ILesson } from "@repo/types";

type CoursePageLoaderData = {
  course: ICourse;
  lessons: ILesson[];
};

export default function CoursePage() {
  const { course, lessons } = useLoaderData() as CoursePageLoaderData;

  return (
    <section className="list">
      <div className="card">
        <span className="badge">HSK {course.level}</span>
        <h1 style={{ margin: "0.7rem 0 0.35rem" }}>{course.titleEn}</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>
          {course.titleZh} · {course.titlePinyin}
        </p>
      </div>

      <div className="card list">
        <h2 style={{ margin: 0 }}>Lessons</h2>
        {lessons.map((lesson) => (
          <Link
            key={lesson._id}
            className="row"
            to={`/course/${course.slug}/lesson/${lesson.order}`}
          >
            <div
              className="toolbar"
              style={{ justifyContent: "space-between" }}
            >
              <strong>Lesson {lesson.order}</strong>
              <span className="badge">{lesson.type}</span>
            </div>
            <div>{lesson.titleEn}</div>
            <div style={{ color: "var(--muted)" }}>{lesson.titleZh}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
