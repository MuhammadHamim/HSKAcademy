import type { IReading } from "@repo/types";
import { AudioButton } from "./AudioButton";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";

type ReadingTabProps = {
  readings: IReading[];
};

export function ReadingTab({ readings }: ReadingTabProps) {
  const { showEnglish, showPinyin } = useLessonPreferencesStore();

  return (
    <div className="list">
      {readings.map((reading) => (
        <div key={reading._id} className="card list">
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <div>
              <h3 style={{ margin: 0 }}>{reading.titleEn}</h3>
              <div style={{ color: "var(--muted)" }}>{reading.titleZh}</div>
            </div>
            <AudioButton
              audioUrl={reading.listeningUrl}
              fallbackText={reading.titleZh}
              label="Play Lesson Audio"
            />
          </div>
          <div className="list">
            {reading.content
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((block) => (
                <div key={`${reading._id}-${block.order}`} className="row">
                  <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                    {block.narrator || "Narrator"}
                  </div>
                  <div style={{ fontSize: "1.12rem" }}>{block.textZh}</div>
                  {showPinyin ? (
                    <div style={{ color: "var(--muted)" }}>
                      {block.textPinyin}
                    </div>
                  ) : null}
                  {showEnglish ? <div>{block.textEn}</div> : null}
                  <AudioButton
                    audioUrl={block.textAudio}
                    fallbackText={block.textZh}
                  />
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
