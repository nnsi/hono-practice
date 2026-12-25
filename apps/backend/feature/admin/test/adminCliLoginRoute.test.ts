import { newMemoryRateLimitStore } from "@backend/infra/rateLimit";
import { newHonoWithErrorHandling } from "@backend/lib/honoWithErrorHandling";
import { createAdminAuthMiddleware } from "@backend/middleware/adminAuthMiddleware";
import { testDB } from "@backend/test.setup";
import { adminCliLoginCodes, adminSessions } from "@infra/drizzle/schema";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { adminAuthRoute } from "../adminAuthRoute";
import {
  ADMIN_CLI_CODE_TTL_MS,
  createCodeChallenge,
} from "../adminCliLoginPolicy";
import { ADMIN_SESSION_TTL_MS } from "../adminSessionPolicy";
import { newAdminSessionRepository } from "../adminSessionRepository";

const ADMIN_URL = "https://admin.example.com";
const EMAIL = "admin@example.com";
const VERIFIER = "v".repeat(43);

const env = {
  NODE_ENV: "production",
  ADMIN_APP_URL: ADMIN_URL,
  ADMIN_ALLOWED_EMAILS: EMAIL,
  APP_URL: "https://app.example.com",
};

function buildApp() {
  const app = newHonoWithErrorHandling();
  app.route("/admin/auth", adminAuthRoute);
  app.use("/admin/secured", createAdminAuthMiddleware());
  app.get("/admin/secured", (c) => c.json({ ok: true }));
  return app;
}

function request(
  path: string,
  init: { method?: string; token?: string; origin?: string; json?: unknown },
  overrides: Record<string, unknown> = {},
) {
  const headers: Record<string, string> = {};
  if (init.token) headers.Cookie = `admin_session=${init.token}`;
  if (init.origin) headers.Origin = init.origin;
  if (init.json) headers["Content-Type"] = "application/json";
  return buildApp().request(
    path,
    {
      method: init.method ?? "GET",
      headers,
      body: init.json ? JSON.stringify(init.json) : undefined,
    },
    // testDB は beforeAll で作られるため、呼び出し時に渡す
    {
      ...env,
      DB: testDB,
      RATE_LIMIT_STORE: newMemoryRateLimitStore(),
      ...overrides,
    },
  );
}

async function createBrowserSession(email = EMAIL): Promise<string> {
  const { token } = await newAdminSessionRepository(testDB).createAdminSession(
    email,
    "Admin",
    new Date(Date.now() + ADMIN_SESSION_TTL_MS),
  );
  return token;
}

async function requestCode(init: { token?: string; origin?: string }) {
  return request("/admin/auth/cli-code", {
    method: "POST",
    json: { codeChallenge: await createCodeChallenge(VERIFIER) },
    ...init,
  });
}

async function issueCode(): Promise<string> {
  const response = await requestCode({
    token: await createBrowserSession(),
    origin: ADMIN_URL,
  });
  expect(response.status).toBe(200);
  return z.object({ code: z.string() }).parse(await response.json()).code;
}

function exchange(
  code: string,
  codeVerifier = VERIFIER,
  overrides: Record<string, unknown> = {},
) {
  return request(
    "/admin/auth/cli-token",
    { method: "POST", json: { code, codeVerifier } },
    overrides,
  );
}

async function login(): Promise<string> {
  const response = await exchange(await issueCode());
  expect(response.status).toBe(200);
  return z.object({ token: z.string() }).parse(await response.json()).token;
}

async function cliSessions() {
  const rows = await testDB.select().from(adminSessions);
  return rows.filter((row) => row.issuedForCli);
}

describe("admin CLI login", () => {
  beforeEach(async () => {
    await testDB.delete(adminCliLoginCodes);
    await testDB.delete(adminSessions);
  });

  it("matches the RFC 7636 S256 example", async () => {
    await expect(
      createCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).resolves.toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("turns an approved code into a one-hour session", async () => {
    const before = Date.now();
    const response = await exchange(await issueCode());

    expect(response.status).toBe(200);
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { token, email } = z
      .object({ token: z.string(), email: z.string() })
      .parse(await response.json());
    expect(email).toBe(EMAIL);

    const session = await request("/admin/auth/session", { token });
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({ email: EMAIL, name: "Admin" });
    expect((await request("/admin/secured", { token })).status).toBe(200);

    const [row] = await cliSessions();
    const ttl = row.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(ADMIN_SESSION_TTL_MS);
    expect(ttl).toBeLessThan(ADMIN_SESSION_TTL_MS + 30_000);
  });

  it("stores only hashes and expires the code after the TTL", async () => {
    const before = Date.now();
    const code = await issueCode();
    const [row] = await testDB.select().from(adminCliLoginCodes);

    expect(JSON.stringify(row)).not.toContain(code);
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.email).toBe(EMAIL);
    const ttl = row.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(ADMIN_CLI_CODE_TTL_MS);
    expect(ttl).toBeLessThan(ADMIN_CLI_CODE_TTL_MS + 30_000);
  });

  describe("cli-code", () => {
    it.each([
      ["no session", async () => undefined, ADMIN_URL, 401],
      ["unknown session", async () => "unknown-token", ADMIN_URL, 401],
      [
        "disallowed email",
        () => createBrowserSession("other@example.com"),
        ADMIN_URL,
        401,
      ],
      ["foreign origin", createBrowserSession, "https://attacker.example", 403],
      ["general web origin", createBrowserSession, env.APP_URL, 403],
      ["local origin", createBrowserSession, "http://127.0.0.1:5000", 403],
      ["missing origin", createBrowserSession, undefined, 403],
    ])("does not issue a code with %s", async (_, getToken, origin, status) => {
      const response = await requestCode({ token: await getToken(), origin });

      expect(response.status).toBe(status);
      expect(await testDB.select().from(adminCliLoginCodes)).toHaveLength(0);
    });

    it("does not let a CLI session extend itself with a new code", async () => {
      const token = await login();
      await testDB.delete(adminCliLoginCodes);

      const response = await requestCode({ token, origin: ADMIN_URL });

      expect(response.status).toBe(403);
      expect(await testDB.select().from(adminCliLoginCodes)).toHaveLength(0);
    });

    it("rejects a malformed challenge", async () => {
      const response = await request("/admin/auth/cli-code", {
        method: "POST",
        token: await createBrowserSession(),
        origin: ADMIN_URL,
        json: { codeChallenge: "short" },
      });
      expect(response.status).toBe(400);
    });
  });

  describe("cli-token", () => {
    it("rejects an expired code", async () => {
      const code = await issueCode();
      await testDB
        .update(adminCliLoginCodes)
        .set({ expiresAt: new Date(Date.now() - 1) });

      expect((await exchange(code)).status).toBe(401);
      expect(await cliSessions()).toHaveLength(0);
    });

    it("rejects a used code", async () => {
      const code = await issueCode();
      expect((await exchange(code)).status).toBe(200);
      expect((await exchange(code)).status).toBe(401);
      expect(await cliSessions()).toHaveLength(1);
    });

    it("rejects a mismatched verifier", async () => {
      const code = await issueCode();
      expect((await exchange(code, "w".repeat(43))).status).toBe(401);
      expect(await cliSessions()).toHaveLength(0);
    });

    it("rejects an unknown code", async () => {
      expect((await exchange("a".repeat(43))).status).toBe(401);
      expect(await cliSessions()).toHaveLength(0);
    });

    it("rejects an email removed from the allowlist after approval", async () => {
      const code = await issueCode();
      const response = await exchange(code, VERIFIER, {
        ADMIN_ALLOWED_EMAILS: "other@example.com",
      });
      expect(response.status).toBe(401);
      expect(await cliSessions()).toHaveLength(0);
    });

    it("lets only one of several concurrent exchanges succeed", async () => {
      const code = await issueCode();
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => exchange(code)),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([
        200, 401, 401, 401, 401,
      ]);
      expect(await cliSessions()).toHaveLength(1);
    });

    it("applies the login rate limit", async () => {
      const RATE_LIMIT_STORE = newMemoryRateLimitStore();
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++) {
        const response = await exchange("a".repeat(43), VERIFIER, {
          RATE_LIMIT_STORE,
        });
        statuses.push(response.status);
      }
      expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    });
  });

  describe("CLI session", () => {
    it("is rejected after logout", async () => {
      const token = await login();
      const logout = await request("/admin/auth/logout", {
        method: "POST",
        token,
      });
      expect(logout.status).toBe(200);
      expect((await request("/admin/auth/session", { token })).status).toBe(
        401,
      );
      expect((await request("/admin/secured", { token })).status).toBe(401);
    });

    it("is rejected after it expires", async () => {
      const token = await login();
      await testDB
        .update(adminSessions)
        .set({ expiresAt: new Date(Date.now() - 1) });
      expect((await request("/admin/secured", { token })).status).toBe(401);
    });

    it("is rejected when its email leaves the allowlist", async () => {
      const token = await login();
      const response = await request(
        "/admin/secured",
        { token },
        { ADMIN_ALLOWED_EMAILS: "other@example.com" },
      );
      expect(response.status).toBe(401);
    });

    it.each([
      "stg",
      "production",
    ])("is not accepted as a bearer token in %s", async (NODE_ENV) => {
      const token = await login();
      const response = await buildApp().request(
        "/admin/secured",
        { headers: { Authorization: `Bearer ${token}` } },
        { ...env, DB: testDB, NODE_ENV },
      );
      expect(response.status).toBe(401);
    });
  });
});
