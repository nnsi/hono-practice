import { useContactForm as useSharedContactForm } from "@packages/frontend-shared/hooks";
import { useTranslation } from "@packages/i18n";
import { useNavigate } from "@tanstack/react-router";

import { apiClient } from "../../api/apiClient";

export function useContactForm() {
  const { t } = useTranslation("contact");
  const navigate = useNavigate();

  const form = useSharedContactForm({
    submit: (json) => apiClient.contact.$post({ json }),
    onSuccess: () => {
      navigate({ to: "/" });
    },
    messages: {
      rateLimitError: t("contact.rateLimitError"),
      genericError: t("contact.genericError"),
    },
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await form.handleSubmit();
  };

  return { ...form, handleSubmit };
}
