import type { RequestHandler } from "express";

export const listComments: RequestHandler = (_req, res) => {
  res.json({ success: true, data: [] });
};

export const createComment: RequestHandler = (_req, res) => {
  res.status(201).json({ success: true, data: { id: "todo" } });
};
