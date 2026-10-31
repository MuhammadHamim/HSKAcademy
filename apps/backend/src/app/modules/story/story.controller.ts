import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAuth,
  requireContentManager,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { sendEtagResponse } from "@/lib/utils/sendEtagResponse.js";
import {
  buildPublicContentCacheQuery,
  invalidatePublicContentCache,
  readThroughPublicContentCache,
} from "@/lib/publicContentCache.js";
import { StoryService } from "./story.service.js";
import { CreateStorySchema, UpdateStorySchema } from "./story.validation.js";

function resolveLatestUpdatedAt(
  items: Array<{ updatedAt?: unknown }> | { updatedAt?: unknown } | null,
): Date | undefined {
  const records = Array.isArray(items) ? items : items ? [items] : [];

  const latest = records.reduce<Date | null>((currentLatest, item) => {
    const rawUpdatedAt = item.updatedAt;
    if (!rawUpdatedAt) return currentLatest;

    const candidate = new Date(String(rawUpdatedAt));
    if (!Number.isFinite(candidate.getTime())) return currentLatest;

    if (!currentLatest || candidate > currentLatest) return candidate;
    return currentLatest;
  }, null);

  return latest ?? undefined;
}

@singleton()
@Controller("/api/v1")
export class StoryController {
  constructor(
    @inject(StoryService) private readonly storyService: StoryService,
  ) {}

  // ─── Public endpoints ─────────────────────────────────────────

  @Get("/stories")
  async listStories(req: Request, res: Response) {
    const query = req.query as Record<string, unknown>;
    const queryText = buildPublicContentCacheQuery(query);
    const cacheSegment = queryText ? `stories?${queryText}` : "stories";

    const result = await readThroughPublicContentCache(cacheSegment, () =>
      this.storyService.listByQuery({ ...query, publishStatus: "published" }),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
      lastModifiedAt: resolveLatestUpdatedAt(
        result.data as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  @Get("/stories/:slug")
  async getStoryBySlug(req: Request, res: Response) {
    const slug = String(req.params.slug);
    const story = await readThroughPublicContentCache(`story:${slug}`, () =>
      this.storyService.getBySlug(slug),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: story,
      lastModifiedAt: resolveLatestUpdatedAt(
        story as { updatedAt?: unknown } | null,
      ),
    });
  }

  // ─── Admin endpoints ─────────────────────────────────────────

  @Get("/admin/stories", [requireAuth, requireContentManager])
  async adminListStories(req: Request, res: Response) {
    const result = await this.storyService.listByQuery(
      req.query as Record<string, unknown>,
    );

    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Post("/admin/stories", [
    requireAuth,
    requireContentManager,
    validateRequest(CreateStorySchema),
  ])
  async createStory(req: Request, res: Response) {
    const story = await this.storyService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 201,
      message: "Story created",
      data: story,
    });
  }

  @Patch("/admin/stories/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateStorySchema),
  ])
  async updateStory(req: Request, res: Response) {
    const story = await this.storyService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Story updated",
      data: story,
    });
  }

  @Patch("/admin/stories/:id/publish", [requireAuth, requireContentManager])
  async togglePublish(req: Request, res: Response) {
    const story = await this.storyService.togglePublish(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Publish status toggled",
      data: story,
    });
  }

  @Delete("/admin/stories/:id", [requireAuth, requireContentManager])
  async deleteStory(req: Request, res: Response) {
    await this.storyService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Story deleted",
      data: null,
    });
  }
}
