import { Router } from "express";
import { requireAuth, requireRole } from "@/middleware/auth";
import {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} from "@/modules/products/products.controller";

const router = Router();

router.get("/", listProducts);
router.get("/:productId", getProduct);
router.post("/", requireAuth, createProduct);
router.patch("/:productId", requireAuth, updateProduct);
router.delete("/:productId", requireAuth, requireRole("admin"), deleteProduct);

export default router;
