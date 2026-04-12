import { inject, singleton } from "tsyringe";
import type { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get } from "@/lib/decorator/router.decorator.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { cacheAside } from "@/lib/cache/cacheAside.js";
import { getJSON, setJSON, setNxEx, del } from "@/lib/redis/redis.helper.js";
import { namespacedRedisKey, buildSearchCacheKey } from "@/lib/redis/redis.keys.js";
import { HskContentService } from "@/app/modules/hsk-content/hsk-content.service.js";

function parsePositiveLevel(input: string): number {
  const level = Number(input);
  if (!Number.isFinite(level) || level < 1 || level > 9) {
    throw new Error("HSK level must be between 1 and 9");
  }

  return Math.trunc(level);
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

@singleton()
@Controller("/api")
export class HskContentController {
  constructor(
    @inject(HskContentService)
    private readonly hskContentService: HskContentService,
  ) {}

  @Get("/vocab/:level")
  async getVocabularyByLevel(req: Request, res: Response) {
    const level = parsePositiveLevel(String(req.params.level));
    const key = `hsk:vocab:level:${level}`;

    const data = await cacheAside({
      req,
      res,
      key,
      ttlSeconds: 86_400,
      endpointLabel: "GET /api/vocab/:level",
      fetcher: () => this.hskContentService.getVocabularyByLevel(level),
    });

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/grammar/:category")
  async getGrammarByCategory(req: Request, res: Response) {
    const category = String(req.params.category).trim();
    if (!category) {
      throw new Error("Grammar category is required");
    }

    const key = `hsk:grammar:${category.toLowerCase()}`;

    const data = await cacheAside({
      req,
      res,
      key,
      ttlSeconds: 86_400,
      endpointLabel: "GET /api/grammar/:category",
      fetcher: () => this.hskContentService.getGrammarByCategory(category),
    });

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/quiz/:level/pool")
  async getQuizPoolByLevel(req: Request, res: Response) {
    const level = parsePositiveLevel(String(req.params.level));
    const key = `hsk:quiz:level:${level}:pool`;

    const data = await cacheAside({
      req,
      res,
      key,
      ttlSeconds: 21_600,
      endpointLabel: "GET /api/quiz/:level/pool",
      fetcher: () => this.hskContentService.getQuizPoolByLevel(level),
    });

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/radicals")
  async getRadicals(req: Request, res: Response) {
    const data = await cacheAside({
      req,
      res,
      key: "hsk:radicals",
      ttlSeconds: 604_800,
      endpointLabel: "GET /api/radicals",
      fetcher: () => this.hskContentService.getRadicals(),
    });

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/hsk-levels")
  async getHskLevels(req: Request, res: Response) {
    const data = await cacheAside({
      req,
      res,
      key: "hsk:levels:all",
      ttlSeconds: 604_800,
      endpointLabel: "GET /api/hsk-levels",
      fetcher: () => this.hskContentService.getHskLevels(),
    });

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/search/hsk")
  async searchHsk(req: Request, res: Response) {
    const query = String(req.query.q ?? "").trim();
    if (!query) {
      sendResponse(res, {
        statusCode: 200,
        data: [],
      });
      return;
    }

    const levelParam = req.query.level;
    const level =
      typeof levelParam === "string" && levelParam.trim().length > 0
        ? parsePositiveLevel(levelParam)
        : undefined;

    const cacheKey = buildSearchCacheKey(query, level);
    const cached = await getJSON<unknown[]>(cacheKey);

    if (cached) {
      res.setHeader("X-Cache", "HIT");
      sendResponse(res, { statusCode: 200, data: cached });
      return;
    }

    const lockKey = namespacedRedisKey("lock", cacheKey);
    const lockAcquired = await setNxEx(lockKey, String(Date.now()), 5);

    if (!lockAcquired) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await sleep(120);
        const pendingCached = await getJSON<unknown[]>(cacheKey);
        if (pendingCached) {
          res.setHeader("X-Cache", "HIT");
          sendResponse(res, { statusCode: 200, data: pendingCached });
          return;
        }
      }
    }

    try {
      const data = await this.hskContentService.searchHskContent(query, level);
      void setJSON(cacheKey, data, 600);
      res.setHeader("X-Cache", "MISS");
      sendResponse(res, { statusCode: 200, data });
    } finally {
      if (lockAcquired) {
        void del(lockKey);
      }
    }
  }
}
