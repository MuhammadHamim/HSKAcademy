import type { LearnerToastVariant } from "@/stores/learner-toast-store";

type FeedbackTemplate = {
  title: string;
  description: string;
  variant: LearnerToastVariant;
};

type AttemptFeedbackContext = {
  correct: boolean;
  exerciseId: string;
  section: string;
  attemptNumber: number;
  recoveredFromMistake?: boolean;
};

type SectionMilestoneContext = {
  section: string;
  answered: number;
  total: number;
};

const RECENT_MESSAGE_KEYS: string[] = [];
const RECENT_MESSAGE_LIMIT = 10;

const CORRECT_TEMPLATES: FeedbackTemplate[] = [
  {
    title: "Sharp move",
    description: "You landed that one cleanly.",
    variant: "success",
  },
  {
    title: "Dialed in",
    description: "Your pattern recognition is warming up.",
    variant: "success",
  },
  {
    title: "Solid answer",
    description: "That response was exam-ready.",
    variant: "success",
  },
  {
    title: "Precision unlocked",
    description: "You are reading this sentence structure with confidence.",
    variant: "success",
  },
];

const RECOVERY_TEMPLATES: FeedbackTemplate[] = [
  {
    title: "Great recovery",
    description: "You corrected the miss and turned it into progress.",
    variant: "success",
  },
  {
    title: "Comeback complete",
    description: "Your second pass was much stronger.",
    variant: "success",
  },
  {
    title: "Reset and nailed",
    description: "You bounced back quickly. Keep that rhythm.",
    variant: "success",
  },
];

const MISTAKE_TEMPLATES: FeedbackTemplate[] = [
  {
    title: "Not quite",
    description: "That answer took the scenic route. Try again.",
    variant: "warning",
  },
  {
    title: "Close, but not yet",
    description: "Your guess was confident. Now make it accurate.",
    variant: "warning",
  },
  {
    title: "Small plot twist",
    description: "The sentence had other plans. One more attempt.",
    variant: "warning",
  },
  {
    title: "Wrong turn",
    description: "You are one adjustment away from the right lane.",
    variant: "warning",
  },
];

function rememberMessageKey(key: string): void {
  RECENT_MESSAGE_KEYS.unshift(key);
  if (RECENT_MESSAGE_KEYS.length > RECENT_MESSAGE_LIMIT) {
    RECENT_MESSAGE_KEYS.length = RECENT_MESSAGE_LIMIT;
  }
}

function hashSeed(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash);
}

function pickTemplate(
  templates: FeedbackTemplate[],
  seed: string,
  category: string,
): FeedbackTemplate {
  if (templates.length === 0) {
    return {
      title: "Progress update",
      description: "Keep going. You're building consistency.",
      variant: "info",
    };
  }

  const baseIndex = hashSeed(seed) % templates.length;

  for (let offset = 0; offset < templates.length; offset += 1) {
    const index = (baseIndex + offset) % templates.length;
    const key = `${category}:${index}`;

    if (!RECENT_MESSAGE_KEYS.includes(key)) {
      rememberMessageKey(key);
      const candidate = templates[index];
      if (candidate) {
        return candidate;
      }
    }
  }

  const fallbackKey = `${category}:${baseIndex}`;
  rememberMessageKey(fallbackKey);
  return (
    templates[baseIndex] ??
    templates[0] ?? {
      title: "Progress update",
      description: "Keep going. You're building consistency.",
      variant: "info",
    }
  );
}

export function buildAttemptFeedbackMessage(
  context: AttemptFeedbackContext,
): FeedbackTemplate {
  const seed = `${context.exerciseId}:${context.section}:${context.attemptNumber}`;

  if (context.correct) {
    if (context.recoveredFromMistake) {
      return pickTemplate(RECOVERY_TEMPLATES, seed, "recovery");
    }

    return pickTemplate(CORRECT_TEMPLATES, seed, "correct");
  }

  return pickTemplate(MISTAKE_TEMPLATES, seed, "mistake");
}

export function buildSectionMilestoneMessage(
  context: SectionMilestoneContext,
): FeedbackTemplate {
  const percent =
    context.total > 0
      ? Math.round((context.answered / context.total) * 100)
      : 0;

  if (context.answered >= context.total && context.total > 0) {
    return {
      title: `${context.section} complete`,
      description: "Section done. You are building real momentum.",
      variant: "success",
    };
  }

  if (percent >= 70) {
    return {
      title: "Strong progress",
      description: `${percent}% of this section answered. Keep pushing.`,
      variant: "info",
    };
  }

  return {
    title: "Progress saved",
    description: `${context.answered}/${context.total} exercises answered in ${context.section}.`,
    variant: "info",
  };
}
