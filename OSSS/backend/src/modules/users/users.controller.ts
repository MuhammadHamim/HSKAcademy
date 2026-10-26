import type { RequestHandler } from "express";

export const listUsers: RequestHandler = (_req, res) => {
  res.json({ success: true, data: [] });
};

export const updateUserRole: RequestHandler = (_req, res) => {
  res.json({ success: true, message: "Role update placeholder" });
};

export const deleteUser: RequestHandler = (_req, res) => {
  res.status(204).send();
};
