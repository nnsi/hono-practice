import type { AdminAuthUsecase } from "./adminAuthUsecase";

export function newAdminAuthHandler(usecase: AdminAuthUsecase) {
  return {
    googleLogin: (credential: string) => usecase.googleLogin(credential),
    devLogin: (origin: string, host: string) => usecase.devLogin(origin, host),
    getSession: (token: string | undefined) => usecase.getSession(token),
    logout: (token: string | undefined) => usecase.logout(token),
    issueCliCode: async (token: string | undefined, codeChallenge: string) => {
      const { code, expiresAt } = await usecase.issueCliCode(
        token,
        codeChallenge,
      );
      return { code, expiresAt: expiresAt.toISOString() };
    },
    exchangeCliCode: async (code: string, codeVerifier: string) => {
      const session = await usecase.exchangeCliCode(code, codeVerifier);
      return {
        token: session.token,
        email: session.email,
        name: session.name,
        expiresAt: session.expiresAt.toISOString(),
      };
    },
  };
}

export type AdminAuthHandler = ReturnType<typeof newAdminAuthHandler>;
