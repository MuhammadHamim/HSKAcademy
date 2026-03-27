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
      <h3 className="section-title">Workbook Listening Practice</h3>
      <p className="lesson-copy">
        Listen, repeat aloud, then verify your understanding.
      </p>
      {drills.map((drill, idx) => (
        <div key={drill.key} className="row list">
          <div className="toolbar toolbar-space-between">
            <p className="lesson-question">
              Drill {idx + 1}: {drill.narrator}
            </p>
            <AudioButton audioUrl={drill.audio} fallbackText={drill.textZh} />
          </div>
          <p className="reading-main-text">{drill.textZh}</p>
          <p className="lesson-copy-strong">{drill.textEn}</p>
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
      <h3 className="section-title">Workbook Reading Comprehension</h3>
      <p className="lesson-copy">
        Read first in Chinese, then reveal the English translation to
        self-check.
      </p>
      {passages.map((passage, idx) => (
        <div key={passage.id} className="row list">
          <div className="toolbar toolbar-space-between">
            <p className="lesson-question">
              Passage {idx + 1}: {passage.title}
            </p>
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
              className="compact-list compact-list-xxs"
            >
              <p className="reading-main-text">{block.textZh}</p>
              {revealed[passage.id] ? (
                <p className="lesson-copy-strong">{block.textEn}</p>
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
      <h3 className="section-title">Workbook Writing Practice</h3>
      <p className="lesson-copy">
        Build your own sentences and use the grammar hints as scaffolding.
      </p>
      {prompts.map((prompt, idx) => (
        <div key={prompt.id} className="row list">
          <p className="lesson-question">
            Prompt {idx + 1}. {prompt.prompt}
          </p>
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
          <span className="meta-note">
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
