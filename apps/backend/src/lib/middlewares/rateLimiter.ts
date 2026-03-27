import rateLimit from "express-rate-limit";
import config from "@/app/config/index.js";

const isDev = config.NODE_ENV === "development";

const rateLimitResponse = {
  success: false,
  message: "Too many requests, please try again later",
  errorSources: [
    { path: "", message: "Rate limit exceeded. Please slow down." },
  ],
};

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDev ? 1000 : 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDev ? 50 : 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    ...rateLimitResponse,
    message: "Too many authentication attempts",
  },
});
