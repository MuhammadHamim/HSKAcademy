import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  deleteAdminAudioData,
  uploadAdminMediaData,
} from "@/features/content/services/admin-media-data.service";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";
import {
  persistSingleChapter,
  persistStoryMetadata,
  type StoryDraft,
} from "./story-import.service";
import { ManualChapterForm, type ChapterDraft } from "./ManualChapterForm";
import { ChapterJsonImportPanel } from "./ChapterJsonImportPanel";
import { StoryChaptersPanel } from "./StoryChaptersPanel";
import { StoryLibraryPanel } from "./StoryLibraryPanel";
import { StoryMetadataForm } from "./StoryMetadataForm";
import type { Story, StoryAudioSegment, StoryChapter } from "./story.types";
import {
  DEFAULT_STORY_AUDIO_OPTIONS,
  type StoryAudioGenerationOptions,
} from "./StoryAudioOptionsControl";
import { synthesizeStoryAudioPart } from "./story-audio-generation.service";
import {
  splitStoryAudioText,
  STORY_AUDIO_CHUNK_MAX_LENGTH,
} from "./story-audio-chunks";

const EMPTY_STORY: StoryDraft = {
  titleEn: "",
  titleZh: "",
  hskLevel: 4,
  genre: "slice-of-life",
  description: "",
  tags: [],
  isFeatured: false,
  publishStatus: "draft",
};

const EMPTY_CHAPTER: ChapterDraft = {
  titleEn: "",
  titleZh: "",
  publishStatus: "draft",
  paragraphs: [{ hanzi: "", translation: "" }],
  focusedWords: [],
};

export function StoriesManager({ accessToken }: { accessToken: string }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [chapters, setChapters] = useState<StoryChapter[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [hskFilter, setHskFilter] = useState<number | "all">("all");
  const [storyDraft, setStoryDraft] = useState<StoryDraft>(EMPTY_STORY);
  const [chapterDraft, setChapterDraft] = useState<ChapterDraft>(EMPTY_CHAPTER);
  const [editingChapter, setEditingChapter] = useState<StoryChapter | null>(
    null,
  );
  const [busy, setBusy] = useState("");
  const [audioText, setAudioText] = useState<Record<string, string>>({});
  const [audioSettings, setAudioSettings] = useState<
    Record<string, StoryAudioGenerationOptions>
  >({});
  const [audioProgress, setAudioProgress] = useState<
    Record<
      string,
      {
        completed: number;
        total: number;
        retrying?: { part: number; attempt: number };
      }
    >
  >({});
  const [batchAudioOptions, setBatchAudioOptions] =
    useState<StoryAudioGenerationOptions>(DEFAULT_STORY_AUDIO_OPTIONS);
  const [batchAudioProgress, setBatchAudioProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [failedBatchChapterIds, setFailedBatchChapterIds] = useState<string[]>(
    [],
  );

  const selectedStory = useMemo(
    () => stories.find((story) => story._id === selectedId),
    [selectedId, stories],
  );

  const loadStories = useCallback(async () => {
    await ensureFirebaseAdminAccess();
    const result = await getDocs(
      query(collection(firestoreDb, "stories"), orderBy("updatedAt", "desc")),
    );
    const items = result.docs.map(
      (item) => ({ ...item.data(), _id: item.id }) as Story,
    );
    setStories(items);
    setSelectedId((current) =>
      items.some((item) => item._id === current) ? current : "",
    );
  }, []);

  const loadChapters = useCallback(async () => {
    if (!selectedId) {
      setChapters([]);
      return;
    }
    await ensureFirebaseAdminAccess();
    const result = await getDocs(
      query(
        collection(firestoreDb, "stories", selectedId, "chapters"),
        orderBy("chapterNumber", "asc"),
      ),
    );
    const items = await Promise.all(
      result.docs.map(async (item) => {
        const focusedWordsSnapshot = await getDoc(
          doc(
            firestoreDb,
            "stories",
            selectedId,
            "chapters",
            item.id,
            "focusedWords",
            "content",
          ),
        );
        const focusedWords = focusedWordsSnapshot.data()?.words;
        return {
          ...item.data(),
          _id: item.id,
          focusedWords: Array.isArray(focusedWords) ? focusedWords : [],
        } as StoryChapter;
      }),
    );
    setChapters(items);
  }, [selectedId]);

  useEffect(() => {
    void loadStories().catch((error: unknown) =>
      toast.error(
        error instanceof Error ? error.message : "Could not load stories.",
      ),
    );
  }, [loadStories]);

  useEffect(() => {
    void loadChapters().catch((error: unknown) =>
      toast.error(
        error instanceof Error ? error.message : "Could not load chapters.",
      ),
    );
  }, [loadChapters]);

  useEffect(() => {
    const story = stories.find((item) => item._id === selectedId);
    if (!story) return;
    setStoryDraft({
      titleEn: story.titleEn,
      titleZh: story.titleZh,
      titlePinyin: story.titlePinyin,
      slug: story.slug,
      hskLevel: story.hskLevel,
      genre: story.genre,
      description: story.description,
      descriptionZh: story.descriptionZh,
      tags: story.tags ?? [],
      isFeatured: story.isFeatured ?? false,
      publishStatus: story.publishStatus,
    });
    setEditingChapter(null);
    setChapterDraft({
      ...EMPTY_CHAPTER,
      publishStatus: "draft",
    });
  }, [selectedId]);

  const startNewStory = () => {
    setSelectedId("");
    setStoryDraft({ ...EMPTY_STORY });
    setChapters([]);
    setEditingChapter(null);
    setChapterDraft({ ...EMPTY_CHAPTER });
  };

  const saveStory = async () => {
    setBusy("story");
    try {
      await ensureFirebaseAdminAccess();
      const saved = await persistStoryMetadata(
        storyDraft,
        selectedId || undefined,
      );
      setSelectedId(saved.id);
      await loadStories();
      toast.success(
        selectedId
          ? "Story details saved."
          : "Empty story created. Select it to add chapters.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save story.",
      );
    } finally {
      setBusy("");
    }
  };

  const autoFillChapter = (chapter: ChapterDraft) => {
    setChapterDraft(chapter);
    setEditingChapter(null);
  };

  const updateStoryDraft = (value: StoryDraft) => {
    setStoryDraft(value);
  };

  const saveChapter = async () => {
    if (!selectedId) return;
    setBusy("chapter");
    try {
      await ensureFirebaseAdminAccess();
      const nextNumber =
        editingChapter?.chapterNumber ??
        Math.max(0, ...chapters.map((chapter) => chapter.chapterNumber)) + 1;
      await persistSingleChapter(
        selectedId,
        chapterDraft,
        nextNumber,
        editingChapter?._id,
        selectedStory?.publishStatus ?? "draft",
      );
      setEditingChapter(null);
      setChapterDraft({
        ...EMPTY_CHAPTER,
        publishStatus: "draft",
      });
      await Promise.all([loadChapters(), loadStories()]);
      toast.success(editingChapter ? "Chapter updated." : "Chapter created.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save chapter.",
      );
    } finally {
      setBusy("");
    }
  };

  const editChapter = (chapter: StoryChapter) => {
    setEditingChapter(chapter);
    setChapterDraft({
      titleEn: chapter.titleEn,
      titleZh: chapter.titleZh,
      titlePinyin: chapter.titlePinyin,
      audioUrl: chapter.audioUrl,
      publishStatus: chapter.publishStatus,
      paragraphs: chapter.sentences?.length
        ? chapter.sentences
        : chapter.rawText
            .split(/\n+/)
            .filter(Boolean)
            .map((hanzi) => ({ hanzi, translation: "" })),
      focusedWords: chapter.focusedWords ?? [],
    });
  };

  const toggleStory = async (story: Story) => {
    try {
      await ensureFirebaseAdminAccess();
      const storyChapters =
        story._id === selectedId
          ? chapters
          : (
              await getDocs(
                collection(firestoreDb, "stories", story._id, "chapters"),
              )
            ).docs.map((item) => item.data() as StoryChapter);
      if (
        story.publishStatus === "draft" &&
        !storyChapters.some((chapter) => chapter.publishStatus === "published")
      ) {
        toast.error(
          "Publish at least one chapter before publishing this story.",
        );
        return;
      }
      await updateDoc(doc(firestoreDb, "stories", story._id), {
        publishStatus:
          story.publishStatus === "published" ? "draft" : "published",
        updatedAt: new Date().toISOString(),
      });
      await loadStories();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update story.",
      );
    }
  };

  const toggleChapterPublish = async (chapter: StoryChapter) => {
    try {
      await ensureFirebaseAdminAccess();
      const nextStatus =
        chapter.publishStatus === "published" ? "draft" : "published";
      const remainingPublished = chapters.some(
        (item) =>
          item._id !== chapter._id && item.publishStatus === "published",
      );
      const batch = writeBatch(firestoreDb);
      batch.update(
        doc(firestoreDb, "stories", chapter.story, "chapters", chapter._id),
        { publishStatus: nextStatus, updatedAt: new Date().toISOString() },
      );
      if (nextStatus === "draft" && !remainingPublished) {
        batch.update(doc(firestoreDb, "stories", chapter.story), {
          publishStatus: "draft",
          updatedAt: new Date().toISOString(),
        });
      }
      await batch.commit();
      await loadChapters();
      await loadStories();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update chapter status.",
      );
    }
  };

  const deleteChapter = async (chapter: StoryChapter) => {
    if (
      !window.confirm(
        `Delete chapter ${chapter.chapterNumber}: ${chapter.titleEn}?`,
      )
    )
      return;
    try {
      await ensureFirebaseAdminAccess();
      const remainingChapters = chapters.filter(
        (item) => item._id !== chapter._id,
      );
      const batch = writeBatch(firestoreDb);
      batch.delete(
        doc(firestoreDb, "stories", chapter.story, "chapters", chapter._id),
      );
      batch.update(doc(firestoreDb, "stories", chapter.story), {
        totalChapters: remainingChapters.length,
        ...(remainingChapters.some((item) => item.publishStatus === "published")
          ? {}
          : { publishStatus: "draft" }),
        updatedAt: new Date().toISOString(),
      });
      await batch.commit();
      if (editingChapter?._id === chapter._id) {
        setEditingChapter(null);
        setChapterDraft({
          ...EMPTY_CHAPTER,
          publishStatus: "draft",
        });
      }
      await Promise.all([loadChapters(), loadStories()]);
      toast.success("Chapter deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete chapter.",
      );
    }
  };

  const deleteStory = async (story: Story) => {
    if (
      !window.confirm(
        `Delete “${story.titleEn}” and all of its chapters? This cannot be undone.`,
      )
    )
      return;
    try {
      await ensureFirebaseAdminAccess();
      const chapterSnapshot = await getDocs(
        collection(firestoreDb, "stories", story._id, "chapters"),
      );
      const batch = writeBatch(firestoreDb);
      chapterSnapshot.docs.forEach((chapter) => batch.delete(chapter.ref));
      batch.delete(doc(firestoreDb, "stories", story._id));
      await batch.commit();
      if (selectedId === story._id) {
        setSelectedId("");
        setChapters([]);
        setEditingChapter(null);
        setChapterDraft({ ...EMPTY_CHAPTER });
      }
      await loadStories();
      toast.success("Story and its chapters deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete story.",
      );
    }
  };

  const attachAudio = async (chapter: StoryChapter, file?: File) => {
    if (!file) return;
    setBusy(`${chapter._id}:audio`);
    try {
      await ensureFirebaseAdminAccess();
      const previousAudioUrls = [
        chapter.audioUrl,
        ...(chapter.audioSegments ?? []).map((segment) => segment.url),
      ].filter((url): url is string => Boolean(url));
      const uploaded = await uploadAdminMediaData(file, accessToken, {
        purpose: "story-audio",
        source: "stories",
        scopeKey: chapter._id,
      });
      await updateDoc(
        doc(firestoreDb, "stories", chapter.story, "chapters", chapter._id),
        {
          audioUrl: uploaded.url,
          audioSegments: [],
          audioSegmentsStatus: "incomplete",
          audioDurationMs: Math.round(uploaded.bytes / 12_000 * 1000),
          updatedAt: new Date().toISOString(),
        },
      );
      if (previousAudioUrls.length) {
        try {
          await deleteAdminAudioData(
            previousAudioUrls.filter((url) => url !== uploaded.url),
            accessToken,
          );
        } catch {
          toast.warning("New audio uploaded, but the previous file could not be removed.");
        }
      }
      await loadChapters();
      toast.success("Audio uploaded.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Audio upload failed.",
      );
    } finally {
      setBusy("");
    }
  };

  const deleteAudio = async (chapter: StoryChapter) => {
    if (!window.confirm("Remove all audio from this chapter?")) return;
    setBusy(`${chapter._id}:audio-delete`);
    try {
      await ensureFirebaseAdminAccess();
      const audioUrls = [
        chapter.audioUrl,
        ...(chapter.audioSegments ?? []).map((segment) => segment.url),
      ].filter((url): url is string => Boolean(url));
      await deleteAdminAudioData(audioUrls, accessToken);
      await updateDoc(
        doc(firestoreDb, "stories", chapter.story, "chapters", chapter._id),
        {
          audioUrl: deleteField(),
          audioSegments: deleteField(),
          audioSegmentsStatus: deleteField(),
          audioDurationMs: deleteField(),
          updatedAt: new Date().toISOString(),
        },
      );
      await loadChapters();
      toast.success("Chapter audio removed.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove chapter audio.",
      );
    } finally {
      setBusy("");
    }
  };

  const generateAudio = async (
    chapter: StoryChapter,
    options: StoryAudioGenerationOptions,
    showToast = true,
    keepBatchBusy = false,
  ): Promise<boolean> => {
    if (!keepBatchBusy) setBusy(`${chapter._id}:generate`);
    try {
      await ensureFirebaseAdminAccess();
      const text = audioText[chapter._id]?.trim() || chapter.rawText;
      if (!text) throw new Error("Add Chinese narration text first.");
      if (text.length > 12_000) {
        throw new Error("Keep story narration under 12,000 characters.");
      }
      const chunks = splitStoryAudioText(text, STORY_AUDIO_CHUNK_MAX_LENGTH);
      if (chunks.length > 160) {
        throw new Error("This narration is too long. Split it into more chapters first.");
      }

      const chapterRef = doc(
        firestoreDb,
        "stories",
        chapter.story,
        "chapters",
        chapter._id,
      );
      const existingSegments = chapter.audioSegments ?? [];
      const previousAudioUrls = [
        chapter.audioUrl,
        ...existingSegments.map((segment) => segment.url),
      ].filter((url): url is string => Boolean(url));
      const generatedSegments = chunks.map((chunk, index) => {
        const existing = existingSegments.find(
          (segment) =>
            segment.index === index &&
            segment.text === chunk &&
            segment.voice === options.voice &&
            segment.rate === options.rate &&
            Boolean(segment.url),
        );
        return existing;
      });
      let completed = generatedSegments.filter(Boolean).length;
      let persistedSegments = generatedSegments.filter(
        (segment): segment is StoryAudioSegment => Boolean(segment),
      );
      setAudioProgress((current) => ({
        ...current,
        [chapter._id]: { completed, total: chunks.length },
      }));
      await updateDoc(chapterRef, {
        audioSegments: persistedSegments,
        audioSegmentsStatus: "generating",
        updatedAt: new Date().toISOString(),
      });

      try {
        for (let index = 0; index < chunks.length; index += 1) {
          if (generatedSegments[index]) continue;
          const chunk = chunks[index]!;
          const audio = await synthesizeStoryAudioPart(
            {
              text: chunk,
              source: "stories",
              purpose: `story-chapter-${chapter._id}-part-${index + 1}`,
              ...options,
            },
            accessToken,
            (attempt) =>
              setAudioProgress((current) => ({
                ...current,
                [chapter._id]: {
                  completed,
                  total: chunks.length,
                  retrying: { part: index + 1, attempt },
                },
              })),
          );
          persistedSegments = [
            ...persistedSegments.filter((segment) => segment.index !== index),
            {
              index,
              text: chunk,
              url: audio.url,
              durationSeconds: audio.bytes / 12_000,
              voice: options.voice,
              rate: options.rate,
            },
          ].sort((a, b) => a.index - b.index);
          completed += 1;
          setAudioProgress((current) => ({
            ...current,
            [chapter._id]: { completed, total: chunks.length },
          }));
          await updateDoc(chapterRef, {
            audioSegments: persistedSegments,
            audioSegmentsStatus: "generating",
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (error) {
        await updateDoc(chapterRef, {
          audioSegmentsStatus: "incomplete",
          updatedAt: new Date().toISOString(),
        });
        throw error;
      }

      const audioDurationMs = Math.round(
        persistedSegments.reduce(
          (total, segment) => total + segment.durationSeconds,
          0,
        ) * 1000,
      );
      await updateDoc(
        chapterRef,
        {
          audioSegments: persistedSegments,
          audioSegmentsStatus: "ready",
          audioDurationMs,
          audioUrl: deleteField(),
          updatedAt: new Date().toISOString(),
        },
      );
      const currentAudioUrls = new Set(
        persistedSegments.map((segment) => segment.url),
      );
      try {
        await deleteAdminAudioData(
          previousAudioUrls.filter((url) => !currentAudioUrls.has(url)),
          accessToken,
        );
      } catch {
        toast.warning("Audio generated, but one or more previous files could not be removed.");
      }
      await loadChapters();
      if (showToast)
        toast.success(`Narration generated in ${chunks.length} parts and attached.`);
      return true;
    } catch (error) {
      await loadChapters().catch(() => {});
      if (showToast)
        toast.error(
          error instanceof Error ? error.message : "Audio generation failed.",
        );
      return false;
    } finally {
      if (!keepBatchBusy) setBusy("");
      setAudioProgress((current) => {
        const next = { ...current };
        delete next[chapter._id];
        return next;
      });
    }
  };

  const generateAllAudio = async (chapterIds = chapters.map((item) => item._id)) => {
    if (!chapterIds.length || busy === "chapters:generate") return;
    const selected = chapters.filter((chapter) => chapterIds.includes(chapter._id));
    setBusy("chapters:generate");
    setBatchAudioProgress({ completed: 0, total: selected.length });
    setFailedBatchChapterIds([]);
    const failed: string[] = [];
    try {
      for (let index = 0; index < selected.length; index += 1) {
        const chapter = selected[index]!;
        const success = await generateAudio(
          chapter,
          batchAudioOptions,
          false,
          true,
        );
        if (!success) failed.push(chapter._id);
        setBatchAudioProgress({ completed: index + 1, total: selected.length });
      }
      setFailedBatchChapterIds(failed);
      if (failed.length) {
        toast.error(`${failed.length} chapter audio job(s) failed. You can retry them.`);
      } else {
        toast.success(`Generated audio for ${selected.length} chapter(s).`);
      }
    } finally {
      setBusy("");
      setBatchAudioProgress(null);
    }
  };

  return (
    <main className="w-full min-w-0 p-1 sm:p-2">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">
            Reader content · Firestore
          </p>
          <h1 className="mt-1 text-3xl font-black">Chinese Stories</h1>
          <p className="mt-2 text-muted-foreground">
            Create content manually, or auto-fill the same editable fields from
            JSON.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStories()}
          className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-semibold"
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </header>
      <div className="space-y-6">
        <StoryLibraryPanel
          stories={stories}
          selectedId={selectedId}
          onSelect={(id) => {
            setEditingChapter(null);
            setSelectedId(id);
          }}
          onToggle={(story) => void toggleStory(story)}
          onDelete={(story) => void deleteStory(story)}
          hskFilter={hskFilter}
          onHskFilterChange={setHskFilter}
        />
        {selectedId ? (
          <div className="grid gap-6 xl:grid-cols-[minmax(20rem,.75fr)_minmax(0,1.25fr)]">
            <StoryMetadataForm
              value={storyDraft}
              existing
              canPublish={chapters.some(
                (chapter) => chapter.publishStatus === "published",
              )}
              busy={busy === "story"}
              onChange={updateStoryDraft}
              onSave={() => void saveStory()}
              onNew={startNewStory}
            />
            <div className="space-y-6">
              <div className="rounded-md border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
                <span className="font-semibold">Selected story:</span>{" "}
                {selectedStory?.titleEn ?? selectedId}
                <span className="ml-2 text-muted-foreground">
                  · HSK {selectedStory?.hskLevel}
                </span>
              </div>
              <ChapterJsonImportPanel onAutoFill={autoFillChapter} />
              <ManualChapterForm
                value={chapterDraft}
                editing={!!editingChapter}
                busy={busy === "chapter"}
                accessToken={accessToken}
                onChange={setChapterDraft}
                onSave={() => void saveChapter()}
                onCancel={() => {
                  setEditingChapter(null);
                  setChapterDraft({
                    ...EMPTY_CHAPTER,
                    publishStatus: "draft",
                  });
                }}
              />
              <StoryChaptersPanel
                chapters={chapters}
                busyKey={busy}
                audioText={audioText}
                audioSettings={audioSettings}
                audioProgress={audioProgress}
                onAudioTextChange={(id, text) =>
                  setAudioText((current) => ({ ...current, [id]: text }))
                }
                onAudioSettingsChange={(id, options) =>
                  setAudioSettings((current) => ({ ...current, [id]: options }))
                }
                onUpload={(chapter, file) => void attachAudio(chapter, file)}
                onGenerate={(chapter, options) =>
                  void generateAudio(chapter, options)
                }
                onEdit={editChapter}
                onTogglePublish={(chapter) =>
                  void toggleChapterPublish(chapter)
                }
                onDelete={(chapter) => void deleteChapter(chapter)}
                onDeleteAudio={(chapter) => void deleteAudio(chapter)}
                batchAudioOptions={batchAudioOptions}
                onBatchAudioOptionsChange={setBatchAudioOptions}
                onGenerateAll={() => void generateAllAudio()}
                onRetryFailed={() => void generateAllAudio(failedBatchChapterIds)}
                batchBusy={busy === "chapters:generate"}
                batchProgress={batchAudioProgress}
                failedChapterIds={failedBatchChapterIds}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[minmax(20rem,.75fr)_minmax(0,1.25fr)]">
            <StoryMetadataForm
              value={storyDraft}
              existing={false}
              canPublish={false}
              busy={busy === "story"}
              onChange={updateStoryDraft}
              onSave={() => void saveStory()}
              onNew={startNewStory}
            />
            <section className="grid min-h-64 place-items-center rounded-md border border-dashed border-border bg-card p-8 text-center">
              <div>
                <Plus className="mx-auto text-primary" />
                <h2 className="mt-3 font-bold">
                  Create a story, then select it
                </h2>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Select a story above to manage its chapters and audio.
                </p>
              </div>
            </section>
          </div>
        )}
        </div>
      <style>{`.admin-input{width:100%;border:1px solid var(--border);border-radius:.375rem;background:var(--background);color:var(--foreground);padding:.7rem .8rem;font-size:.9rem;outline:none}.admin-input:focus{box-shadow:0 0 0 2px color-mix(in oklab,var(--primary) 25%,transparent);border-color:var(--primary)}.admin-input::placeholder{color:var(--muted-foreground);opacity:.75}`}</style>
    </main>
  );
}
