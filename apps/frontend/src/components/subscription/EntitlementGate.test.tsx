import { i18next, initI18n } from "@packages/i18n";
import { render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { EntitlementGate } from "./EntitlementGate";

vi.mock("../../hooks/usePlan", () => ({ usePlan: () => "free" }));

describe("EntitlementGate の案内文", () => {
  beforeAll(async () => {
    await initI18n({ lng: "ja" });
  });
  afterEach(async () => {
    await i18next.changeLanguage("ja");
  });

  const renderText = (onUpgrade?: () => void) =>
    render(
      <EntitlementGate feature="apiKey" onUpgrade={onUpgrade}>
        content
      </EntitlementGate>,
    ).container.textContent;

  it("アップグレードできないときは誘導文とボタンを出さない", () => {
    expect(renderText()).toBe(
      "Pro プラン限定機能API キー管理は Pro プランでご利用いただけます。",
    );
  });

  it("アップグレードできるときは誘導文とボタンを出す", () => {
    expect(renderText(vi.fn())).toBe(
      "Pro プラン限定機能API キー管理は Pro プランでご利用いただけます。アップグレードして全機能をお使いください。Pro にアップグレード",
    );
  });

  it("英語でも文の間に空白が入る", async () => {
    await i18next.changeLanguage("en");
    expect(renderText(vi.fn())).toContain(
      "Available on the Pro plan: API key management. Upgrade to use all features.",
    );
  });
});
