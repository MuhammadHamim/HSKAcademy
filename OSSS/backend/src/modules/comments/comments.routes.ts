import { Router } from "express";
import { requireAuth } from "@/middleware/auth";
import {
  listComments,
  createComment,
} from "@/modules/comments/comments.controller";

const router = Router({ mergeParams: true });

router.get("/", listComments);
router.post("/", requireAuth, createComment);

export default router;
