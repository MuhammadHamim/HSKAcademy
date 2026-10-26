import type { RequestHandler } from "express";

export const getMe: RequestHandler = (req, res) => {
  res.json({ success: true, data: req.user ?? null });
};
