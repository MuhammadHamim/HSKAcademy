import { injectable } from "tsyringe";
import { randomUUID } from "node:crypto";
import type { AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import { ActivitySessionModel } from "./activity.model.js";
import type {
  ActivityContext,
  ActivityListQuery,
  ActivityWriteInput,
  IActivitySessionDocument,
} from "./activity.interface.js";

const RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
const HEARTBEAT_MAX_INTERVAL_SECONDS = 60;
const DEFAULT_PAGE_SIZE = 25;
const MAX_SEGMENTS_PER_SESSION = 2000;

function cleanContext(context?: ActivityContext): ActivityContext | undefined {
  if (!context) return undefined;

  const entries = Object.entries(context).filter(([, value]) => {
    return value !== undefined && value !== "";
  });

  return entries.length > 0
    ? (Object.fromEntries(entries) as ActivityContext)
    : undefined;
}

function sameContext(
  left?: ActivityContext,
  right?: ActivityContext,
): boolean {
  return JSON.stringify(left ?? {}) === JSON.stringify(right ?? {});
}

function toDate(value: string | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : fallback;
}

function buildRange(query: ActivityListQuery) {
  const now = new Date();
  const fallbackFrom = new Date(now.getTime() - RETENTION_MS);
  const from = toDate(query.from, fallbackFrom);
  const to = toDate(query.to, now);
  return { $gte: from, $lte: to };
}

function applyActivityDelta(
  session: IActivitySessionDocument,
  context: ActivityContext | undefined,
  now: Date,
  end: boolean,
): void {
  const previous = session.lastActivityAt.getTime();
  const elapsed = Math.min(
    HEARTBEAT_MAX_INTERVAL_SECONDS,
    Math.max(0, Math.floor((now.getTime() - previous) / 1000)),
  );
  const nextContext = cleanContext(context);
  const currentSegment = session.segments.at(-1);

  if (!currentSegment || !sameContext(session.currentContext, nextContext)) {
    if (currentSegment && !currentSegment.endedAt) {
      currentSegment.endedAt = now;
    }
    session.segments.push({
      ...(nextContext ?? {}),
      startedAt: now,
      durationSeconds: 0,
    });
  } else {
    currentSegment.durationSeconds += elapsed;
    currentSegment.endedAt = end ? now : undefined;
  }

  session.durationSeconds += elapsed;
  session.currentContext = nextContext;
  session.lastActivityAt = now;
  if (end) session.endedAt = now;
  session.expiresAt = new Date(now.getTime() + RETENTION_MS);

  const cutoff = new Date(now.getTime() - RETENTION_MS);
  session.segments = session.segments
    .filter((segment) => segment.startedAt >= cutoff)
    .slice(-MAX_SEGMENTS_PER_SESSION);
}

function toSafeSession(session: IActivitySessionDocument) {
  return {
    _id: String(session._id),
    sessionId: session.sessionId,
    userId: session.userId,
    userName: session.userName,
    userEmail: session.userEmail,
    startedAt: session.startedAt.toISOString(),
    lastActivityAt: session.lastActivityAt.toISOString(),
    endedAt: session.endedAt?.toISOString(),
    durationSeconds: session.durationSeconds,
    currentContext: session.currentContext,
    segments: session.segments.map((segment) => ({
      ...segment,
      startedAt: segment.startedAt.toISOString(),
      endedAt: segment.endedAt?.toISOString(),
    })),
  };
}

@injectable()
export class ActivityService {
  async start(user: NonNullable<AuthRequest["user"]>, input: ActivityWriteInput) {
    const now = new Date();
    const existing = await ActivitySessionModel.findOne({
      sessionId: input.sessionId,
      userId: user._id,
    }).exec();
    if (existing) return toSafeSession(existing);

    const session = await ActivitySessionModel.create({
      sessionId: input.sessionId,
      userId: user._id,
      userName: user.name,
      userEmail: user.email,
      startedAt: now,
      lastActivityAt: now,
      durationSeconds: 0,
      currentContext: cleanContext(input.context),
      segments: [{
        ...(cleanContext(input.context) ?? {}),
        startedAt: now,
        durationSeconds: 0,
      }],
      expiresAt: new Date(now.getTime() + RETENTION_MS),
    });

    return toSafeSession(session);
  }

  async update(
    userId: string,
    input: ActivityWriteInput,
    end = false,
  ) {
    const session = await ActivitySessionModel.findOne({
      sessionId: input.sessionId,
      userId,
    }).exec();
    if (!session) return null;

    applyActivityDelta(session, input.context, new Date(), end);
    await session.save();
    return toSafeSession(session);
  }

  async list(query: ActivityListQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? DEFAULT_PAGE_SIZE));
    const range = buildRange(query);
    const search = query.search?.trim();
    const match: Record<string, unknown> = { lastActivityAt: range };
    if (search) {
      match.$or = [
        { userName: { $regex: search, $options: "i" } },
        { userEmail: { $regex: search, $options: "i" } },
        { userId: { $regex: search, $options: "i" } },
      ];
    }

    const [rows, totals] = await Promise.all([
      ActivitySessionModel.aggregate([
        { $match: match },
        {
          $group: {
            _id: "$userId",
            userName: { $last: "$userName" },
            userEmail: { $last: "$userEmail" },
            totalSeconds: { $sum: "$durationSeconds" },
            sessionCount: { $sum: 1 },
            lastActivityAt: { $max: "$lastActivityAt" },
          },
        },
        { $sort: { lastActivityAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
      ]).exec(),
      ActivitySessionModel.aggregate([
        { $match: match },
        { $group: { _id: "$userId" } },
        { $count: "total" },
      ]).exec(),
    ]);

    const total = Number(totals[0]?.total ?? 0);
    return {
      data: rows.map((row) => ({
        userId: row._id,
        userName: row.userName,
        userEmail: row.userEmail,
        totalSeconds: row.totalSeconds,
        sessionCount: row.sessionCount,
        lastActivityAt: new Date(row.lastActivityAt).toISOString(),
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: page * limit < total,
        paginationType: "offset" as const,
      },
    };
  }

  async listUser(userId: string, query: ActivityListQuery) {
    const range = buildRange(query);
    const sessions = await ActivitySessionModel.find({
      userId,
      lastActivityAt: range,
    })
      .sort({ lastActivityAt: -1 })
      .lean()
      .exec();
    return sessions.map((session) => toSafeSession(session as unknown as IActivitySessionDocument));
  }
}

export function createActivitySessionId(): string {
  return randomUUID();
}