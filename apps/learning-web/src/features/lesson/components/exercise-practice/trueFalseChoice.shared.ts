export type DecisionChoiceId = "TRUE" | "FALSE";

export type DecisionChoiceConfig = {
  id: DecisionChoiceId;
  marker: string;
  primary: string;
  pinyin: string;
  english: string;
  optionThemeClass: string;
};

export const DECISION_CHOICES: DecisionChoiceConfig[] = [
  {
    id: "TRUE",
    marker: "✓",
    primary: "True",
    pinyin: "dui",
    english: "Mark",
    optionThemeClass:
      "bg-emerald-100/80 border-emerald-400 dark:bg-emerald-500/18 dark:border-emerald-400/50",
  },
  {
    id: "FALSE",
    marker: "X",
    primary: "False",
    pinyin: "cuo",
    english: "Cross",
    optionThemeClass:
      "bg-red-100/80 border-red-400 dark:bg-red-500/18 dark:border-red-400/50",
  },
];

const CHOICE_BY_ID = new Map<DecisionChoiceId, DecisionChoiceConfig>(
  DECISION_CHOICES.map((choice) => [choice.id, choice]),
);

export function resolveDecisionChoice(
  choiceId: string | undefined,
): DecisionChoiceConfig | undefined {
  if (choiceId !== "TRUE" && choiceId !== "FALSE") {
    return undefined;
  }

  return CHOICE_BY_ID.get(choiceId);
}

export function resolveDecisionChoiceLabel(
  choiceId: string | undefined,
): string {
  const choice = resolveDecisionChoice(choiceId);
  if (!choice) {
    return "Not configured";
  }

  return `${choice.marker} ${choice.primary}`;
}

export function resolveDecisionRowTheme(
  selectedChoiceId: string | undefined,
): string {
  if (selectedChoiceId === "TRUE") {
    return "border-emerald-400 bg-emerald-100/80 dark:bg-emerald-500/18 dark:border-emerald-400/50";
  }

  if (selectedChoiceId === "FALSE") {
    return "border-red-400 bg-red-100/80 dark:bg-red-500/18 dark:border-red-400/50";
  }

  return "border-stone-200 bg-stone-50/60 dark:border-border dark:bg-muted/30";
}
