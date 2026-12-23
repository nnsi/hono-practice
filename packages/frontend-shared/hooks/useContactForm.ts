import { useState } from "react";

import type { ContactRequest } from "@packages/types/request";

export type ContactCategory = NonNullable<ContactRequest["category"]> | "";

/** 成功メッセージを見せてから遷移するまでの時間 */
export const CONTACT_SUCCESS_DELAY_MS = 2000;

export type UseContactFormOptions = {
  submit: (request: ContactRequest) => Promise<{ ok: boolean; status: number }>;
  /** 送信成功から CONTACT_SUCCESS_DELAY_MS 後に呼ばれる。画面遷移に使う */
  onSuccess: () => void;
  messages: { rateLimitError: string; genericError: string };
};

export type UseContactFormReturn = {
  email: string;
  category: ContactCategory;
  body: string;
  isSubmitting: boolean;
  isSuccess: boolean;
  error: string;
  charCount: number;
  setEmail: (v: string) => void;
  setCategory: (v: ContactCategory) => void;
  setBody: (v: string) => void;
  handleSubmit: () => Promise<void>;
};

export function useContactForm({
  submit,
  onSuccess,
  messages,
}: UseContactFormOptions): UseContactFormReturn {
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<ContactCategory>("");
  const [body, setBody] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    setError("");
    setIsSubmitting(true);

    try {
      const res = await submit({
        email,
        body,
        ...(category !== "" ? { category } : {}),
      });

      if (!res.ok) {
        setError(
          res.status === 429 ? messages.rateLimitError : messages.genericError,
        );
        return;
      }

      setIsSuccess(true);
      setTimeout(onSuccess, CONTACT_SUCCESS_DELAY_MS);
    } catch {
      setError(messages.genericError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    email,
    category,
    body,
    isSubmitting,
    isSuccess,
    error,
    charCount: body.length,
    setEmail,
    setCategory,
    setBody,
    handleSubmit,
  };
}
