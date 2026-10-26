import { Router } from "express";
import { requireAuth } from "@/middleware/auth";
import {
  listMessages,
  createMessage,
} from "@/modules/messages/messages.controller";

const router = Router();

router.use(requireAuth);

router.get("/", listMessages);
router.post("/", createMessage);

export default router;
