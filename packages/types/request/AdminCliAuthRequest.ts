import { z } from "zod";

// SHA-256 / 32 バイト乱数を base64url (パディングなし) にした長さ
const base64Url32BytesSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const AdminCliCodeRequestSchema = z.object({
  codeChallenge: base64Url32BytesSchema,
});

export type AdminCliCodeRequest = z.infer<typeof AdminCliCodeRequestSchema>;

export const AdminCliTokenRequestSchema = z.object({
  code: base64Url32BytesSchema,
  // RFC 7636 の code_verifier
  codeVerifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
});

export type AdminCliTokenRequest = z.infer<typeof AdminCliTokenRequestSchema>;
