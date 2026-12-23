import { i18next, initI18n } from "@packages/i18n";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@packages/frontend-shared", () => ({ reportError: vi.fn() }));

import { ErrorBoundary } from "./ErrorBoundary";

function Broken(): never {
  throw new Error("boom");
}

const renderBroken = () =>
  render(
    <ErrorBoundary reportErrorOptions={{} as never}>
      <Broken />
    </ErrorBoundary>,
  );

// 先頭のケースは未初期化の i18next に依存するため、順序を変えない
describe("ErrorBoundary", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("翻訳が初期化されていなくても文言を表示する", () => {
    expect(i18next.isInitialized).toBeFalsy();
    renderBroken();
    expect(screen.getByText("エラーが発生しました")).toBeTruthy();
    expect(document.body.textContent).toContain(
      "予期しないエラーが発生しました。リトライしても解決しない場合は、ページを再読み込みしてください。",
    );
    expect(screen.getByRole("button", { name: "リトライ" })).toBeTruthy();
  });

  it("英語で初期化されていれば英語で表示する", async () => {
    await initI18n({ lng: "en" });
    renderBroken();
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
});
