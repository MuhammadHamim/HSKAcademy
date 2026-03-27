import { Link } from "react-router";
import type { ICourse } from "@repo/types";

type CourseGridProps = {
  courses: ICourse[];
};

export function CourseGrid({ courses }: CourseGridProps) {
  return (
    <div className="grid course-grid">
      {courses.map((course) => (
        <Link key={course._id} to={`/course/${course.slug}`} className="card">
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <strong>HSK {course.level}</strong>
            <span className="badge">
              {course.isPublished ? "Published" : "Draft"}
            </span>
          </div>
          <h3 style={{ margin: "0.8rem 0 0.4rem" }}>{course.titleEn}</h3>
          <p style={{ margin: 0, color: "var(--muted)" }}>{course.titleZh}</p>
          <p style={{ margin: "0.35rem 0", color: "var(--muted)" }}>
            {course.titlePinyin}
          </p>
          <p
            style={{
              margin: "0.75rem 0 0",
              color: "var(--muted)",
              fontSize: "0.92rem",
            }}
          >
            {course.description || "Interactive Chinese lesson track."}
          </p>
        </Link>
      ))}
    </div>
  );
}
