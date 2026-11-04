import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { BookOpen, Search, SlidersHorizontal } from "lucide-react";
import { listStories } from "@/features/stories/story.service";
import { STORY_GENRES, type IStory } from "@/features/stories/types";
import { storyCoverTheme } from "@/features/stories/story-cover";
import { storyBasePath } from "@/features/stories/story-path";
import { listViewedContent } from "@/features/content/content-view.service";
import { useAuth } from "@/hooks/useAuth";

export default function StoriesPage() {
  const { hskLevel: levelParam } = useParams();
  const routeLevel = Number(levelParam?.match(/^hsk-(\d+)$/)?.[1] ?? 0);
  const { isAuthenticated } = useAuth();
  const [stories, setStories] = useState<IStory[]>([]);
  const [viewedStoryIds, setViewedStoryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [level, setLevel] = useState(routeLevel ? String(routeLevel) : "");
  const [genre, setGenre] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      listStories({
        hskLevel: level ? Number(level) : undefined,
        genre: genre || undefined,
        search: search.trim() || undefined,
      }),
      isAuthenticated
        ? listViewedContent("story")
        : Promise.resolve(new Set<string>()),
    ])
      .then(([items, viewedIds]) => {
        if (active) {
          setStories(items);
          setViewedStoryIds(viewedIds);
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Stories could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, level, genre, search]);
  useEffect(() => {
    setLevel(routeLevel ? String(routeLevel) : "");
  }, [routeLevel]);
  const featured = useMemo(
    () => stories.filter((story) => story.isFeatured),
    [stories],
  );
  return (
    <main className="w-full min-w-0 py-2">
      {routeLevel ? (
        <nav
          aria-label="Breadcrumb"
          className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Link to="/stories" className="hover:text-foreground">
            All stories
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-semibold text-foreground">
            HSK {routeLevel}
          </span>
        </nav>
      ) : null}
      <section className="relative overflow-hidden rounded-md border border-border bg-card px-5 py-7 text-foreground shadow-sm sm:px-7 sm:py-8">
        <div className="absolute -right-16 -top-28 h-80 w-80 rounded-full border-[40px] border-white/5" />
        <p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          Reader Library
        </p>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Chinese Story Library
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Stories made for your level, with tap-to-see word glosses, sentence
          translations, pinyin settings, and audio to listen along.
        </p>
        <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <BookOpen size={18} /> {stories.length} stories to explore
        </div>
      </section>
      <section className="mt-5 flex flex-col gap-3 rounded-md border border-border bg-card p-4 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            size={18}
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search stories"
            className="w-full rounded-md border border-border bg-background py-2.5 pl-10 pr-3 outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
        <label className="flex items-center gap-2 rounded-md border border-border bg-background px-3">
          <SlidersHorizontal size={16} className="text-muted-foreground" />
          <span className="sr-only">HSK level</span>
          <select
            value={level}
            onChange={(event) => setLevel(event.target.value)}
            className="min-w-28 bg-transparent py-3 text-foreground outline-none [color-scheme:light] dark:[color-scheme:dark]"
          >
            <option value="">All levels</option>
            {Array.from({ length: 9 }, (_, index) => (
              <option
                key={index + 1}
                value={index + 1}
                style={{
                  backgroundColor: "var(--card)",
                  color: "var(--card-foreground)",
                }}
              >
                HSK {index + 1}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label="Genre"
          value={genre}
          onChange={(event) => setGenre(event.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2.5 text-foreground outline-none [color-scheme:light] dark:[color-scheme:dark]"
        >
          <option value="">All genres</option>
          {STORY_GENRES.map((item) => (
            <option
              key={item.value}
              value={item.value}
              style={{
                backgroundColor: "var(--card)",
                color: "var(--card-foreground)",
              }}
            >
              {item.label}
            </option>
          ))}
        </select>
      </section>
      {featured.length > 0 && !search && !level && !genre ? (
        <div className="mt-10">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">
                Editor’s picks
              </p>
              <h2 className="mt-1 text-2xl font-bold">Start with a favorite</h2>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {featured.slice(0, 2).map((story) => (
              <StoryCard
                key={story._id}
                story={story}
                featured
                isNew={isAuthenticated && !viewedStoryIds.has(story._id)}
              />
            ))}
          </div>
        </div>
      ) : null}
      <div className="mt-10">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-muted-foreground">
            The library
          </p>
          <h2 className="mt-1 text-2xl font-bold">Find your next story</h2>
        </div>
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-72 animate-pulse rounded-md bg-muted"
              />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 p-6 text-destructive"
          >
            {error}
          </div>
        ) : stories.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <StoryCard
                key={story._id}
                story={story}
                isNew={isAuthenticated && !viewedStoryIds.has(story._id)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <BookOpen className="mx-auto text-muted-foreground" />
            <h3 className="mt-3 text-lg font-bold">No stories found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another level or search term.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
function StoryCard({
  story,
  featured = false,
  isNew = false,
}: {
  story: IStory;
  featured?: boolean;
  isNew?: boolean;
}) {
  return (
    <Link
      to={storyBasePath(story)}
      className={`group relative overflow-hidden rounded-md border border-border bg-card shadow-sm transition hover:-translate-y-1 hover:shadow-lg ${featured ? "grid grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[10rem_minmax(0,1fr)] md:flex" : ""}`}
    >
      {isNew && (
        <span className="absolute right-3 top-3 z-[2] inline-flex rounded-md border-2 border-primary-foreground bg-primary px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-primary-foreground shadow-md">
          New
        </span>
      )}
      <div
        className={`relative grid min-h-48 min-w-0 place-items-center overflow-hidden bg-gradient-to-br ${storyCoverTheme(story.slug)} ${featured ? "min-h-44 sm:min-h-56 md:min-h-64 md:w-2/5" : ""}`}
      >
        {story.coverImageUrl ? (
          <img
            src={story.coverImageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <>
            <span className="absolute right-5 top-2 text-8xl font-black text-white/10">
              {story.titleZh.slice(0, 1)}
            </span>
            <div className="relative z-[1] min-w-0 p-3 text-center text-white drop-shadow-md sm:p-6">
              <BookOpen className="mx-auto mb-2 text-white/80 sm:mb-4" size={28} />
              <p className="break-words text-xl font-black leading-tight sm:text-3xl">
                {story.titleZh}
              </p>
              <p className="mt-1 break-words text-xs font-medium text-white/80 sm:text-sm">
                {story.titleEn}
              </p>
            </div>
          </>
        )}
        <span className="absolute left-4 top-4 z-[1] rounded-md border border-border/70 bg-card/95 px-3 py-1 text-xs font-bold text-card-foreground shadow-sm">
          HSK {story.hskLevel}
        </span>
      </div>
      <div className={`${featured ? "min-w-0 p-3 sm:p-5" : "p-5"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-xl font-bold leading-tight sm:text-2xl">
              {story.titleZh}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {story.titlePinyin}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-[10px] font-semibold capitalize text-muted-foreground sm:px-2.5 sm:text-[11px]">
            {story.genre.replaceAll("-", " ")}
          </span>
        </div>
        <h3 className="mt-3 break-words text-base font-bold sm:mt-4 sm:text-lg">
          {story.titleEn}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
          {story.description}
        </p>
        <div className="mt-5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
          <span>
            {story.totalChapters}{" "}
            {story.totalChapters === 1 ? "chapter" : "chapters"}
          </span>
          <span>
            {story.readingTimeMinutes
              ? `${story.readingTimeMinutes} min read`
              : "Open story"}
          </span>
        </div>
      </div>
    </Link>
  );
}
