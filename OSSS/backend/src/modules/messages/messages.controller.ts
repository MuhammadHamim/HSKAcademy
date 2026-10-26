
import type { RequestHandler } from "express";

export const listMessages: RequestHandler = (_req, res) => {
  res.json({ success: true, data: [] });
};

export const createMessage: RequestHandler = (_req, res) => {
  res.status(201).json({ success: true, data: { id: "todo" } });
};
