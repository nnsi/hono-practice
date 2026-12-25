import { AppError, UnauthorizedError } from "@backend/error";
import type { OAuthVerify } from "@backend/feature/auth/oauthVerify";
import { isLocalHost, isLocalOrigin } from "@backend/utils/isLocalOrigin";

import { type AdminAuthConfig, isAdminEmailAllowed } from "./adminAccessPolicy";
import type { AdminCliLoginCodeRepository } from "./adminCliLoginCodeRepository";
import {
  ADMIN_CLI_CODE_TTL_MS,
  createCodeChallenge,
} from "./adminCliLoginPolicy";
import { ADMIN_SESSION_TTL_MS } from "./adminSessionPolicy";
import type {
  AdminSession,
  AdminSessionRepository,
} from "./adminSessionRepository";

type AdminIdentity = { email: string; name: string };
type CreatedAdminSession = AdminIdentity & { token: string; expiresAt: Date };

export type AdminAuthUsecase = {
  googleLogin(credential: string): Promise<CreatedAdminSession>;
  devLogin(origin: string, host: string): Promise<CreatedAdminSession>;
  getSession(token: string | undefined): Promise<AdminIdentity>;
  logout(token: string | undefined): Promise<void>;
  issueCliCode(
    token: string | undefined,
    codeChallenge: string,
  ): Promise<{ code: string; expiresAt: Date }>;
  exchangeCliCode(
    code: string,
    codeVerifier: string,
  ): Promise<CreatedAdminSession>;
};

export function newAdminAuthUsecase(
  repository: AdminSessionRepository,
  cliLoginCodeRepository: AdminCliLoginCodeRepository,
  verifyGoogle: OAuthVerify,
  config: AdminAuthConfig,
  now: () => number = Date.now,
): AdminAuthUsecase {
  const createSession = async (
    email: string,
    name: string,
    options?: { issuedForCli: boolean },
  ): Promise<CreatedAdminSession> => {
    const expiresAt = new Date(now() + ADMIN_SESSION_TTL_MS);
    const { token } = await repository.createAdminSession(
      email,
      name,
      expiresAt,
      options,
    );
    return { email, name, token, expiresAt };
  };

  const requireSession = async (
    token: string | undefined,
  ): Promise<AdminSession> => {
    if (!token) throw new UnauthorizedError("unauthorized");
    const session = await repository.findActiveAdminSessionByToken(token);
    if (!session) throw new UnauthorizedError("unauthorized");
    if (!isAdminEmailAllowed(session.email, config)) {
      await repository.revokeAdminSessionByToken(token);
      throw new UnauthorizedError("unauthorized");
    }
    return session;
  };

  return {
    async googleLogin(credential) {
      const payload = await verifyGoogle(credential, [
        config.googleOAuthClientId,
      ]);
      if (!payload.email || !payload.email_verified) {
        throw new AppError("Email not verified", 403);
      }
      if (config.allowedEmails.length === 0) {
        throw new AppError("Admin access not configured", 500);
      }
      if (!isAdminEmailAllowed(payload.email, config)) {
        throw new AppError("Access denied", 403);
      }
      return createSession(payload.email, payload.name ?? "");
    },

    devLogin(origin, host) {
      if (config.environment !== "development") {
        throw new AppError("Not available", 404);
      }
      if (!isLocalOrigin(origin) && !isLocalHost(host)) {
        throw new AppError("Not available", 403);
      }
      return createSession("dev@localhost", "Dev Admin");
    },

    async getSession(token) {
      const session = await requireSession(token);
      return { email: session.email, name: session.name };
    },

    async logout(token) {
      if (token) await repository.revokeAdminSessionByToken(token);
    },

    async issueCliCode(token, codeChallenge) {
      const session = await requireSession(token);
      // CLI のセッションでコードを発行できると、漏れたトークンで
      // 有効期限を無限に延ばせてしまう
      if (session.issuedForCli) {
        throw new AppError("Browser session required", 403);
      }
      const expiresAt = new Date(now() + ADMIN_CLI_CODE_TTL_MS);
      const code = await cliLoginCodeRepository.createAdminCliLoginCode({
        email: session.email,
        name: session.name,
        codeChallenge,
        expiresAt,
      });
      return { code, expiresAt };
    },

    async exchangeCliCode(code, codeVerifier) {
      const identity = await cliLoginCodeRepository.consumeAdminCliLoginCode(
        code,
        await createCodeChallenge(codeVerifier),
        new Date(now()),
      );
      // 期限切れ・使用済み・verifier 不一致は区別せずに返す
      if (!identity || !isAdminEmailAllowed(identity.email, config)) {
        throw new UnauthorizedError("invalid code");
      }
      return createSession(identity.email, identity.name, {
        issuedForCli: true,
      });
    },
  };
}
