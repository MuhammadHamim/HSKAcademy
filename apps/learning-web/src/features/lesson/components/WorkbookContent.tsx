import { useMemo, useState } from "react";
import type { IGrammar, IReading, IVocabulary } from "@repo/types";
import { AudioButton } from "./AudioButton";

type WorkbookContentProps = {
  tab: "listening" | "reading" | "writing";
  readings: IReading[];
  vocabulary: IVocabulary[];
  grammar: IGrammar[];
};

function WorkbookListening({ readings }: { readings: IReading[] }) {
  const drills = useMemo(
    () =>
      readings
        .flatMap((reading) =>
          (reading.content ?? [])
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((block) => ({
              key: `${reading._id}-${block.order}`,
              narrator: block.narrator || "Narrator",
              textZh: block.textZh,
              textEn: block.textEn,
              audio: block.textAudio,
            })),
        )
        .slice(0, 10),
    [readings],
  );

  if (!drills.length) {
    return (
      <div className="card">
        Workbook listening drills will appear once reading dialogues are added
        to this lesson.
      </div>
    );
  }

  return (
    <div className="card list">
      <h3 style={{ margin: 0 }}>Workbook Listening Practice</h3>
      <p style={{ margin: 0, color: "var(--muted)" }}>
        Listen, repeat aloud, then verify your understanding.
      </p>
      {drills.map((drill, idx) => (
        <div key={drill.key} className="row list">
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <strong>
              Drill {idx + 1}: {drill.narrator}
            </strong>
            <AudioButton audioUrl={drill.audio} fallbackText={drill.textZh} />
          </div>
          <p style={{ margin: 0, fontSize: "1.1rem" }}>{drill.textZh}</p>
          <p style={{ margin: 0, color: "var(--muted)" }}>{drill.textEn}</p>
        </div>
      ))}
    </div>
  );
}

function WorkbookReading({ readings }: { readings: IReading[] }) {
  const passages = useMemo(
    () =>
      readings
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((reading) => ({
          id: reading._id,
          title: reading.titleEn,
          blocks: (reading.content ?? [])
            .slice()
            .sort((a, b) => a.order - b.order),
        })),
    [readings],
  );

  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  if (!passages.length) {
    return (
      <div className="card">
        Workbook reading passages will appear once reading content is available.
      </div>
    );
  }

  return (
    <div className="card list">
      <h3 style={{ margin: 0 }}>Workbook Reading Comprehension</h3>
      <p style={{ margin: 0, color: "var(--muted)" }}>
        Read first in Chinese, then reveal the English translation to
        self-check.
      </p>
      {passages.map((passage, idx) => (
        <div key={passage.id} className="row list">
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <strong>
              Passage {idx + 1}: {passage.title}
            </strong>
            <button
              type="button"
              className="button ghost"
              onClick={() =>
                setRevealed((prev) => ({
                  ...prev,
                  [passage.id]: !prev[passage.id],
                }))
              }
            >
              {revealed[passage.id] ? "Hide Translation" : "Reveal Translation"}
            </button>
          </div>
          {passage.blocks.slice(0, 4).map((block) => (
            <div
              key={`${passage.id}-${block.order}`}
              className="list"
              style={{ gap: "0.2rem" }}
            >
              <p style={{ margin: 0, fontSize: "1.05rem" }}>{block.textZh}</p>
              {revealed[passage.id] ? (
                <p style={{ margin: 0, color: "var(--muted)" }}>
                  {block.textEn}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function WorkbookWriting({
  vocabulary,
  grammar,
}: {
  vocabulary: IVocabulary[];
  grammar: IGrammar[];
}) {
  const prompts = useMemo(
    () =>
      vocabulary
        .slice()
        .sort((a, b) => a.order - b.order)
        .slice(0, 6)
        .map((item, idx) => ({
          id: item._id,
          prompt: `Write one sentence that uses "${item.titleZh}" (${item.titleEn}).`,
          grammarHint: grammar[idx % Math.max(grammar.length, 1)]?.structure,
          keyword: item.titleZh,
        })),
    [grammar, vocabulary],
  );

  const [answers, setAnswers] = useState<Record<string, string>>({});

  if (!prompts.length) {
    return (
      <div className="card">
        Workbook writing drills will appear once vocabulary is available.
      </div>
    );
  }

  return (
    <div className="card list">
      <h3 style={{ margin: 0 }}>Workbook Writing Practice</h3>
      <p style={{ margin: 0, color: "var(--muted)" }}>
        Build your own sentences and use the grammar hints as scaffolding.
      </p>
      {prompts.map((prompt, idx) => (
        <div key={prompt.id} className="row list">
          <strong>
            Prompt {idx + 1}. {prompt.prompt}
          </strong>
          {prompt.grammarHint ? (
            <span className="badge">Grammar hint: {prompt.grammarHint}</span>
          ) : null}
          <textarea
            className="textarea"
            rows={3}
            value={answers[prompt.id] ?? ""}
            onChange={(event) =>
              setAnswers((prev) => ({
                ...prev,
                [prompt.id]: event.target.value,
              }))
            }
            placeholder={`Type your sentence using ${prompt.keyword}`}
          />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {answers[prompt.id]?.trim().length || 0} characters
          </span>
        </div>
      ))}
    </div>
  );
}

export function WorkbookContent({
  tab,
  readings,
  vocabulary,
  grammar,
}: WorkbookContentProps) {
  if (tab === "listening") {
    return <WorkbookListening readings={readings} />;
  }

  if (tab === "reading") {
    return <WorkbookReading readings={readings} />;
  }

  return <WorkbookWriting vocabulary={vocabulary} grammar={grammar} />;
}
