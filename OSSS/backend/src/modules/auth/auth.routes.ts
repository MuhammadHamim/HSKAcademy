import { Router } from "express";
import { getMe } from "@/modules/auth/auth.controller";
import { requireAuth } from "@/middleware/auth";

const router = Router();

router.get("/me", requireAuth, getMe);

export default router;
