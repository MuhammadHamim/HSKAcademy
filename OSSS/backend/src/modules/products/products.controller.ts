import type { RequestHandler } from "express";

export const listProducts: RequestHandler = (_req, res) => {
  res.json({ success: true, data: [] });
};

export const getProduct: RequestHandler = (req, res) => {
  res.json({ success: true, data: { id: req.params.productId } });
};

export const createProduct: RequestHandler = (_req, res) => {
  res.status(201).json({ success: true, data: { id: "todo" } });
};

export const updateProduct: RequestHandler = (req, res) => {
  res.json({ success: true, data: { id: req.params.productId } });
};

export const deleteProduct: RequestHandler = (_req, res) => {
  res.status(204).send();
};
