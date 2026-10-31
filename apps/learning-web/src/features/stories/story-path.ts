import type { IStory } from "./types";

export function storyBasePath(story: Pick<IStory, "hskLevel" | "slug">) {
  return `/stories/hsk-${story.hskLevel}/${story.slug}`;
}

export function storyChapterPath(
  story: Pick<IStory, "hskLevel" | "slug">,
  chapter: Pick<{ slug: string }, "slug">,
) {
  return `${storyBasePath(story)}/${chapter.slug}`;
}
