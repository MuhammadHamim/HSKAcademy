import { Link, useLocation, useParams } from "react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, Headphones, Play, Sparkles } from "lucide-react";
import { getStory, listChapters } from "@/features/stories/story.service";
import { useAuth } from "@/hooks/useAuth";
import type { IStory, IStoryChapter } from "@/features/stories/types";
import { storyCoverTheme } from "@/features/stories/story-cover";
import { storyChapterPath } from "@/features/stories/story-path";

export default function StoryDetailPage() {
  const { slug = "" } = useParams();
  const location = useLocation();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [story, setStory] = useState<IStory | null>(null);
  const [chapters, setChapters] = useState<IStoryChapter[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (authLoading) return;
    let active = true;
    getStory(slug)
      .then(async (item) => {
        const list = isAuthenticated ? await listChapters(item._id) : [];
        if (active) {
          setStory(item);
          setChapters(
            list.toSorted((a, b) => a.chapterNumber - b.chapterNumber),
          );
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Story could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, slug]);
  if (!story)
    return (
      <main className="w-full px-1 py-8">
        {error ? (
          <>
            <p className="text-destructive">{error}</p>
            <Link to="/stories" className="mt-4 inline-block text-primary">
              Back to stories
            </Link>
          </>
        ) : (
          <div className="h-72 animate-pulse rounded-md bg-muted" />
        )}
      </main>
    );
  const firstChapter = chapters[0];
  return (
    <main className="w-full min-w-0 py-2">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
      >
        <Link
          to="/stories"
          className="inline-flex items-center gap-2 font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={17} />
          All stories
        </Link>
        <span className="text-muted-foreground">/</span>
        <Link
          to={`/stories/hsk-${story.hskLevel}`}
          className="font-semibold text-muted-foreground hover:text-foreground"
        >
          HSK {story.hskLevel}
        </Link>
        <span className="text-muted-foreground">/</span>
        <span className="max-w-full break-words font-semibold text-foreground">
          {story.titleEn}
        </span>
      </nav>
      <section className="mt-4 grid overflow-hidden rounded-md border border-border bg-card md:grid-cols-[minmax(15rem,.75fr)_minmax(0,1.25fr)]">
        <div
          className={`relative grid min-h-56 place-items-center overflow-hidden bg-gradient-to-br ${storyCoverTheme(story.slug)} md:min-h-80`}
        >
          {story.coverImageUrl ? (
            <img
              src={story.coverImageUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="relative p-6 text-center text-white drop-shadow-md">
              <span className="block text-8xl font-black text-white/15">
                {story.titleZh.slice(0, 1)}
              </span>
              <span className="mt-2 block text-3xl font-black">
                {story.titleZh}
              </span>
              <span className="mt-1 block text-sm text-white/80">
                {story.titleEn}
              </span>
            </div>
          )}
          <span className="absolute left-4 top-4 z-[1] rounded-md bg-card px-3 py-1.5 text-sm font-bold text-foreground shadow-sm">
            HSK {story.hskLevel}
          </span>
        </div>
        <div className="min-w-0 p-4 sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Sparkles size={14} />
            {story.genre.replaceAll("-", " ")}
            <span className="text-muted-foreground">
              · {isAuthenticated ? chapters.length : story.totalChapters} chapters
            </span>
          </div>
          <p className="mt-5 break-words text-3xl font-black sm:text-4xl">
            {story.titleZh}
          </p>
          <p className="mt-1 break-words text-muted-foreground">
            {story.titlePinyin}
          </p>
          <h1 className="mt-4 break-words text-xl font-bold sm:text-2xl">
            {story.titleEn}
          </h1>
          <p className="mt-3 break-words leading-7 text-muted-foreground">
            {story.description}
          </p>
          {story.difficultyNote ? (
            <p className="mt-4 rounded-md bg-muted p-3 text-sm">
              {story.difficultyNote}
            </p>
          ) : null}
          {isAuthenticated ? (
            <Link
              to={
                firstChapter ? storyChapterPath(story, firstChapter) : "#chapters"
              }
              className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground"
            >
              <Play size={17} fill="currentColor" />
              Start reading
            </Link>
          ) : (
            <Link
              to={`/login?from=${encodeURIComponent(location.pathname)}`}
              className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground"
            >
              <BookOpen size={17} />
              Sign in to view chapters
            </Link>
          )}
        </div>
      </section>
      <section id="chapters" className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-muted-foreground">
              The story
            </p>
            <h2 className="mt-1 text-2xl font-bold">Chapters</h2>
          </div>
          {isAuthenticated ? (
            <span className="text-sm text-muted-foreground">
              {chapters.length} available
            </span>
          ) : null}
        </div>
        {isAuthenticated ? <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {chapters.map((chapter) => (
            <Link
              key={chapter._id}
              to={storyChapterPath(story, chapter)}
              className="group flex min-w-0 w-full max-w-full items-center gap-2 overflow-hidden rounded-md border border-border bg-card p-3 transition hover:border-primary/40 hover:shadow-md sm:gap-4 sm:p-4"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-sm font-bold text-primary sm:h-12 sm:w-12 sm:text-base">
                {String(chapter.chapterNumber).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1 overflow-hidden">
                <span className="block truncate font-bold">
                  {chapter.titleEn}
                </span>
                <span className="mt-1 block truncate text-sm text-muted-foreground">
                  {chapter.titleZh} · {chapter.readingTimeMinutes ?? 1} min
                </span>
              </span>
              {chapter.audioUrl ||
              (chapter.audioSegmentsStatus === "ready" &&
                (chapter.audioSegments?.length ?? 0) > 0) ? (
                <Headphones size={17} className="shrink-0 text-muted-foreground" />
              ) : (
                <BookOpen size={17} className="shrink-0 text-muted-foreground" />
              )}
            </Link>
          ))}
        </div> : (
          <div className="rounded-md border border-border bg-card p-6 text-center">
            <p className="font-semibold">Sign in to see the chapter list and read this story.</p>
            <Link
              to={`/login?from=${encodeURIComponent(location.pathname)}`}
              className="mt-3 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Sign in
            </Link>
          </div>
        )}
        {isAuthenticated && chapters.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-8 text-center text-muted-foreground">
            Chapters are being prepared.
          </p>
        ) : null}
      </section>
    </main>
  );
}
