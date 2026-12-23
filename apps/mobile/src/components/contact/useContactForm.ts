import { useContactForm as useSharedContactForm } from "@packages/frontend-shared/hooks";
import { useTranslation } from "@packages/i18n";
import { useRouter } from "expo-router";

import { getApiUrl } from "../../api/apiClient";
import { customFetch } from "../../api/customFetch";

const API_URL = getApiUrl();

export function useContactForm() {
  const { t } = useTranslation("contact");
  const router = useRouter();

  return useSharedContactForm({
    submit: (request) =>
      customFetch(`${API_URL}/contact`, {
        method: "POST",
        body: JSON.stringify(request),
      }),
    onSuccess: () => {
      router.back();
    },
    messages: {
      rateLimitError: t("contact.rateLimitError"),
      genericError: t("contact.genericError"),
    },
  });
}
