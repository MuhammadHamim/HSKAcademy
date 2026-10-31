import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeApiBaseUrl } from "./api-base-url";

describe("normalizeApiBaseUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("routes the SSO-protected alias through the same-origin API proxy", () => {
    expect(normalizeApiBaseUrl("https://hskbackend.vercel.app/api/v1")).toBe(
      "/backend-api/api/v1",
    );
  });

  it("adds the API path to the proxy for a protected backend root alias", () => {
    expect(normalizeApiBaseUrl("https://hskbackend.vercel.app/")).toBe(
      "/backend-api/api/v1",
    );
  });

  it("uses the public API domain when developing locally", () => {
    vi.stubGlobal("window", { location: { hostname: "localhost" } });
    expect(normalizeApiBaseUrl("https://hskbackend.vercel.app/api/v1")).toBe(
      "https://hsk-academy-backend.vercel.app/api/v1",
    );
  });

  it("leaves other API base URLs unchanged", () => {
    expect(normalizeApiBaseUrl("http://localhost:5000/api/v1")).toBe(
      "http://localhost:5000/api/v1",
    );
  });
});
