import { Link } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";

type LessonHeaderProps = {
  course: ICourse;
  lesson: ILesson;
  progress: {
    percent: number;
    completedCount: number;
    total: number;
    isSyncing: boolean;
  };
};

export function LessonHeader({ course, lesson, progress }: LessonHeaderProps) {
  const {
    activeScope,
    setActiveScope,
    showPinyin,
    setShowPinyin,
    showEnglish,
    setShowEnglish,
    uiLanguage,
    setUiLanguage,
  } = useLessonPreferencesStore();

  const labels =
    uiLanguage === "zh"
      ? {
          courses: "课程",
          lesson: "课",
          standard: "标准",
          workbook: "练习册",
          progress: "进度",
          pinyin: "拼音",
          english: "英文",
          language: "界面",
        }
      : {
          courses: "Courses",
          lesson: "Lesson",
          standard: "Standard",
          workbook: "Workbook",
          progress: "Progress",
          pinyin: "Pinyin",
          english: "English",
          language: "UI",
        };

  return (
    <div className="card" style={{ display: "grid", gap: "0.8rem" }}>
      <div style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
        <Link to="/courses">{labels.courses}</Link> /{" "}
        <Link to={`/course/${course.slug}`}>{course.titleEn}</Link> /{" "}
        {labels.lesson} {lesson.order}
      </div>
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ margin: 0 }}>{lesson.titleEn}</h1>
          <div style={{ color: "var(--muted)" }}>
            {lesson.titleZh} · {lesson.titlePinyin}
          </div>
        </div>
        <span className="badge">
          {lesson.type === "workbook" ? "Workbook" : "Standard"}
        </span>
      </div>
      <div className="toolbar">
        <button
          type="button"
          className={`tab ${activeScope === "standard" ? "active" : ""}`}
          onClick={() => setActiveScope("standard")}
        >
          {labels.standard}
        </button>
        <button
          type="button"
          className={`tab ${activeScope === "workbook" ? "active" : ""}`}
          onClick={() => setActiveScope("workbook")}
        >
          {labels.workbook}
        </button>
        <span className="badge">
          {labels.progress} {progress.percent}% ({progress.completedCount}/
          {progress.total}){progress.isSyncing ? " Syncing" : ""}
        </span>
        <label className="toolbar" style={{ marginLeft: "auto" }}>
          {labels.language}
          <select
            className="select"
            value={uiLanguage}
            onChange={(event) =>
              setUiLanguage(event.target.value as "en" | "zh")
            }
          >
            <option value="en">EN</option>
            <option value="zh">中文</option>
          </select>
        </label>
        <label className="toolbar">
          <input
            type="checkbox"
            checked={showPinyin}
            onChange={(event) => setShowPinyin(event.target.checked)}
          />
          {labels.pinyin}
        </label>
        <label className="toolbar">
          <input
            type="checkbox"
            checked={showEnglish}
            onChange={(event) => setShowEnglish(event.target.checked)}
          />
          {labels.english}
        </label>
      </div>
    </div>
  );
}
