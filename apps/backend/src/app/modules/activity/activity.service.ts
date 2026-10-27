import { injectable } from "tsyringe";
import { randomUUID } from "node:crypto";
import type { AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import { ActivitySessionModel } from "./activity.model.js";
import { ActivityUserModel } from "./activity-user.model.js";
import type {
  ActivityContext,
  ActivityListQuery,
  ActivityWriteInput,
  IActivitySessionDocument,
} from "./activity.interface.js";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const HEARTBEAT_MAX_INTERVAL_SECONDS = 60;
const ACTIVE_WINDOW_MS = 45 * 1000;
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

function sameContext(left?: ActivityContext, right?: ActivityContext): boolean {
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
  resume: boolean,
): number {
  const previous = session.lastActivityAt.getTime();
  const elapsed = resume
    ? 0
    : Math.min(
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

  return elapsed;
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
  async start(
    user: NonNullable<AuthRequest["user"]>,
    input: ActivityWriteInput,
  ) {
    const now = new Date();
    const userEmail =
      user.email.trim().toLowerCase() || `${user._id}@learner.invalid`;
    const userName = user.name.trim() || userEmail;
    const existing = await ActivitySessionModel.findOne({
      sessionId: input.sessionId,
      userId: user._id,
    }).exec();
    if (existing) return toSafeSession(existing);

    const session = await ActivitySessionModel.create({
      sessionId: input.sessionId,
      userId: user._id,
      userName,
      userEmail,
      startedAt: now,
      lastActivityAt: now,
      durationSeconds: 0,
      currentContext: cleanContext(input.context),
      segments: [
        {
          ...(cleanContext(input.context) ?? {}),
          startedAt: now,
          durationSeconds: 0,
        },
      ],
      expiresAt: new Date(now.getTime() + RETENTION_MS),
    });

    await ActivityUserModel.findOneAndUpdate(
      { userId: user._id },
      {
        $setOnInsert: { totalSeconds: 0, sessionCount: 0, isActive: true },
        $set: {
          userName,
          userEmail,
          lastActivityAt: now,
          isActive: true,
          currentContext: cleanContext(input.context),
        },
        $inc: { sessionCount: 1 },
      },
      { upsert: true },
    ).exec();

    return toSafeSession(session);
  }

  async update(userId: string, input: ActivityWriteInput, end = false) {
    const session = await ActivitySessionModel.findOne({
      sessionId: input.sessionId,
      userId,
    }).exec();
    if (!session) return null;

    const now = new Date();
    const elapsed = applyActivityDelta(
      session,
      input.context,
      now,
      end,
      input.resume === true,
    );
    await session.save();
    await ActivityUserModel.findOneAndUpdate(
      { userId },
      {
        $inc: { totalSeconds: elapsed },
        $set: {
          userName: session.userName,
          userEmail: session.userEmail,
          lastActivityAt: now,
          isActive: !end,
          currentContext: cleanContext(input.context),
        },
      },
      { upsert: true },
    ).exec();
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

    const legacyRows = await ActivitySessionModel.aggregate([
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
    ]).exec();
    if (legacyRows.length > 0) {
      await ActivityUserModel.bulkWrite(
        legacyRows.map((row) => ({
          updateOne: {
            filter: { userId: row._id },
            update: {
              $setOnInsert: {
                userId: row._id,
                userName: row.userName,
                userEmail: row.userEmail,
                totalSeconds: row.totalSeconds,
                sessionCount: row.sessionCount,
                isActive: false,
                lastActivityAt: row.lastActivityAt,
              },
            },
            upsert: true,
          },
        })),
      );
    }

    const [rows, total] = await Promise.all([
      ActivityUserModel.find(match)
        .sort({ lastActivityAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      ActivityUserModel.countDocuments(match).exec(),
    ]);
    const now = Date.now();
    return {
      data: rows.map((row) => ({
        userId: row.userId,
        userName: row.userName,
        userEmail: row.userEmail,
        totalSeconds: row.totalSeconds,
        sessionCount: row.sessionCount,
        lastActivityAt: row.lastActivityAt.toISOString(),
        isActive:
          row.isActive &&
          now - row.lastActivityAt.getTime() <= ACTIVE_WINDOW_MS,
        currentContext: row.currentContext,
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
    return sessions.map((session) =>
      toSafeSession(session as unknown as IActivitySessionDocument),
    );
  }
}

export function createActivitySessionId(): string {
  return randomUUID();
}
