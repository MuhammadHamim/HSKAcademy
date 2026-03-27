import type { IGrammar } from "@repo/types";
import { AudioButton } from "./AudioButton";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";

type GrammarTabProps = {
  grammar: IGrammar[];
};

export function GrammarTab({ grammar }: GrammarTabProps) {
  const { showEnglish, showPinyin } = useLessonPreferencesStore();

  return (
    <div className="list">
      {grammar.map((point) => (
        <div key={point._id} className="card list">
          <h3 style={{ margin: 0 }}>{point.title}</h3>
          <div className="badge">{point.structure}</div>
          <p style={{ margin: 0 }}>{point.explanation}</p>

          {point.examples
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((example) => (
              <div key={`${point._id}-${example.order}`} className="row">
                <div style={{ fontSize: "1.05rem" }}>{example.textZh}</div>
                {showPinyin ? (
                  <div style={{ color: "var(--muted)" }}>
                    {example.textPinyin}
                  </div>
                ) : null}
                {showEnglish ? <div>{example.textEn}</div> : null}
                <AudioButton
                  audioUrl={example.textAudio}
                  fallbackText={example.textZh}
                />
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
