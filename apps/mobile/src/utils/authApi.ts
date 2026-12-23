import { i18next } from "@packages/i18n";
import {
  type GetUserResponse,
  GetUserResponseSchema,
} from "@packages/types/response";

import { getApiUrl } from "../api/apiClient";
import { customFetch } from "../api/customFetch";

const API_URL = getApiUrl();

export async function apiGetMe(): Promise<GetUserResponse> {
  const res = await customFetch(`${API_URL}/user/me`);
  if (!res.ok) throw new Error("Failed to fetch user");
  return GetUserResponseSchema.parse(await res.json());
}

export async function apiAppleLink(credential: string) {
  const res = await customFetch(`${API_URL}/auth/apple/link`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  if (!res.ok) {
    if (res.status === 409)
      throw new Error(i18next.t("appleLinkConflict", { ns: "settings" }));
    throw new Error(i18next.t("appleLinkError", { ns: "settings" }));
  }
}

export async function apiGoogleLink(credential: string) {
  const res = await customFetch(`${API_URL}/auth/google/link`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  if (!res.ok) {
    if (res.status === 409)
      throw new Error(i18next.t("googleLinkConflict", { ns: "settings" }));
    throw new Error(i18next.t("googleLinkError", { ns: "settings" }));
  }
}
