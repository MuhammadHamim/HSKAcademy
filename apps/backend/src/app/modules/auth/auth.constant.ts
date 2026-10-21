export const ACCESS_TOKEN_COOKIE = "accessToken" as const;
export const REFRESH_TOKEN_COOKIE = "refreshToken" as const;
export const ADMIN_REFRESH_TOKEN_COOKIE = "adminRefreshToken" as const;
export const LEARNER_REFRESH_TOKEN_COOKIE = "learnerRefreshToken" as const;
export const REFRESH_ROLE_HINT_HEADER = "x-auth-role" as const;

export const AUTH_ROLES = ["admin", "manager", "learner"] as const;
