import { useCallback, useEffect, useState } from "react";

import { useTranslation } from "@packages/i18n";

import { apiClient } from "../../api/apiClient";

type LinkMessage = { type: "success" | "error"; text: string } | null;

export function useGoogleAccount() {
  const { t } = useTranslation("settings");
  const [isGoogleLinked, setIsGoogleLinked] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLinking, setIsLinking] = useState(false);
  const [message, setMessage] = useState<LinkMessage>(null);

  const fetchUserInfo = useCallback(async () => {
    try {
      const res = await apiClient.user.me.$get();
      if (!res.ok) return;
      const user = await res.json();
      setIsGoogleLinked(user.providers?.includes("google") ?? false);
      setGoogleEmail(user.providerEmails?.google ?? null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserInfo();
  }, [fetchUserInfo]);

  const linkGoogle = async (credential: string) => {
    setIsLinking(true);
    setMessage(null);
    try {
      const res = await apiClient.auth.google.link.$post({
        json: { credential },
      });
      if (!res.ok) {
        setMessage({ type: "error", text: t("googleLinkError") });
        return;
      }
      setMessage({ type: "success", text: t("googleLinkComplete") });
      await fetchUserInfo();
    } catch {
      setMessage({ type: "error", text: t("googleLinkError") });
    } finally {
      setIsLinking(false);
    }
  };

  return {
    isGoogleLinked,
    googleEmail,
    isLoading,
    isLinking,
    message,
    linkGoogle,
  };
}

export function useAppleAccount() {
  const { t } = useTranslation("settings");
  const [isAppleLinked, setIsAppleLinked] = useState(false);
  const [appleEmail, setAppleEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLinking, setIsLinking] = useState(false);
  const [message, setMessage] = useState<LinkMessage>(null);

  const fetchUserInfo = useCallback(async () => {
    try {
      const res = await apiClient.user.me.$get();
      if (!res.ok) return;
      const user = await res.json();
      setIsAppleLinked(user.providers?.includes("apple") ?? false);
      setAppleEmail(user.providerEmails?.apple ?? null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserInfo();
  }, [fetchUserInfo]);

  const linkApple = async (credential: string) => {
    setIsLinking(true);
    setMessage(null);
    try {
      const res = await apiClient.auth.apple.link.$post({
        json: { credential },
      });
      if (!res.ok) {
        setMessage({ type: "error", text: t("appleLinkError") });
        return;
      }
      setMessage({ type: "success", text: t("appleLinkComplete") });
      await fetchUserInfo();
    } catch {
      setMessage({ type: "error", text: t("appleLinkError") });
    } finally {
      setIsLinking(false);
    }
  };

  return {
    isAppleLinked,
    appleEmail,
    isLoading,
    isLinking,
    message,
    linkApple,
  };
}
