import { Router } from "express";
import { requireAuth, requireRole } from "@/middleware/auth";
import {
  listUsers,
  updateUserRole,
  deleteUser,
} from "@/modules/users/users.controller";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/", listUsers);
router.patch("/:userId/role", updateUserRole);
router.delete("/:userId", deleteUser);

export default router;
