import { Router } from "express";
import authRoutes from "@/modules/auth/auth.routes";
import usersRoutes from "@/modules/users/users.routes";
import productsRoutes from "@/modules/products/products.routes";
import commentsRoutes from "@/modules/comments/comments.routes";
import messagesRoutes from "@/modules/messages/messages.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/products", productsRoutes);
router.use("/products/:productId/comments", commentsRoutes);
router.use("/messages", messagesRoutes);

export default router;
