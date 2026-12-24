import { i18next, initI18n } from "@packages/i18n";
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const renderButton = vi.fn();

describe("GoogleSignInButton", () => {
  beforeEach(async () => {
    await initI18n({ lng: "ja" });
    renderButton.mockClear();
    vi.resetModules();
    vi.stubEnv("VITE_GOOGLE_OAUTH_CLIENT_ID", "test-client-id");
    vi.stubGlobal("google", {
      accounts: { id: { initialize: vi.fn(), renderButton } },
    });
    // GIS のスクリプトは読み込まず、読み込み完了だけを伝える
    const appendChild = document.head.appendChild.bind(document.head);
    vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
      if (!(node instanceof HTMLScriptElement)) return appendChild(node);
      queueMicrotask(() => node.onload?.(new Event("load")));
      return node;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    { lng: "ja", locale: "ja" },
    { lng: "en", locale: "en" },
    { lng: "en-US", locale: "en" },
  ])("表示言語 $lng の locale を renderButton に渡す", async ({
    lng,
    locale,
  }) => {
    await i18next.changeLanguage(lng);
    const { GoogleSignInButton } = await import("./GoogleSignInButton");
    render(<GoogleSignInButton onSuccess={vi.fn()} onError={vi.fn()} />);

    await waitFor(() => expect(renderButton).toHaveBeenCalled());
    expect(renderButton.mock.lastCall?.[1]).toMatchObject({ locale });
  });
});
