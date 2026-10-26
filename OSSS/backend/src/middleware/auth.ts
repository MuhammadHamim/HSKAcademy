import type { RequestHandler } from "express";
import { firebaseAuth } from "@/lib/firebase";

export type AuthRole = "user" | "admin";

export interface AuthUser {
  uid: string;
  email: string | null;
  role: AuthRole;
  name: string | null;
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, message: "Missing auth token" });
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    const roleClaim = (decoded as { role?: string }).role;
    const role: AuthRole = roleClaim === "admin" ? "admin" : "user";

    req.user = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: decoded.name ?? null,
      role,
    };

    next();
  } catch (error) {
    res.status(401).json({ success: false, message: "Invalid auth token" });
  }
};

export function requireRole(role: AuthRole): RequestHandler {
  return (req, res, next) => {
    const userRole = req.user?.role;
    const authorized =
      userRole === role || (role === "user" && userRole === "admin");

    if (!authorized) {
      res.status(403).json({ success: false, message: "Access denied" });
      return;
    }

    next();
  };
}
