// Auth module is orchestration-only and does not own a standalone collection.
// This file intentionally documents that auth operates on Admin and User models.
export type AuthModuleModelOwner = "admin" | "user";
