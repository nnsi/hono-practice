import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCliCodePost = vi.hoisted(() => vi.fn());
const mockSessionGet = vi.hoisted(() => vi.fn());
const mockSearch = vi.hoisted(() => vi.fn());
const mockRedirect = vi.hoisted(() => vi.fn());

vi.mock("../../utils/apiClient", () => ({
  API_URL: "https://api.example.com",
  adminClient: {
    admin: {
      auth: {
        session: { $get: mockSessionGet },
        "cli-code": { $post: mockCliCodePost },
      },
    },
  },
  setOnUnauthorized: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ useSearch: mockSearch }));

vi.mock("../../utils/cliLogin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/cliLogin")>()),
  redirectToCli: mockRedirect,
}));

import { CliLoginPage } from "./CliLoginPage";

const STATE = "s".repeat(43);
const CHALLENGE = "c".repeat(43);

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CliLoginPage />
    </QueryClientProvider>,
  );
}

describe("CliLoginPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearch.mockReturnValue({
      port: "50123",
      state: STATE,
      code_challenge: CHALLENGE,
    });
    mockSessionGet.mockResolvedValue({
      ok: true,
      json: async () => ({ email: "admin@example.com", name: "Admin" }),
    });
    mockCliCodePost.mockResolvedValue({
      ok: true,
      json: async () => ({ code: "issued-code", expiresAt: "" }),
    });
  });

  it("shows the environment and account, and issues a code only on click", async () => {
    renderPage();

    await screen.findByText("admin@example.com");
    expect(screen.getByText(import.meta.env.MODE)).toBeTruthy();
    expect(screen.getByText("https://api.example.com")).toBeTruthy();
    expect(mockCliCodePost).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "CLI に許可" }));

    await waitFor(() =>
      expect(mockRedirect).toHaveBeenCalledWith(
        `http://127.0.0.1:50123/callback?code=issued-code&state=${STATE}`,
      ),
    );
    expect(mockCliCodePost).toHaveBeenCalledExactlyOnceWith({
      json: { codeChallenge: CHALLENGE },
    });
  });

  it("does not redirect when issuing fails", async () => {
    mockCliCodePost.mockResolvedValue({ ok: false, status: 403 });
    renderPage();
    await screen.findByText("admin@example.com");

    fireEvent.click(screen.getByRole("button", { name: "CLI に許可" }));

    await screen.findByText(/API error: 403/);
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it.each([
    ["port with a host", { port: "80@evil.example" }],
    ["privileged port", { port: "80" }],
    ["port out of range", { port: "70000" }],
    ["missing port", { port: undefined }],
    ["malformed state", { state: "x&code=y" }],
    ["malformed challenge", { code_challenge: "short" }],
  ])("offers no approval for %s", (_, override) => {
    mockSearch.mockReturnValue({
      port: "50123",
      state: STATE,
      code_challenge: CHALLENGE,
      ...override,
    });
    renderPage();

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/URL が正しくありません/)).toBeTruthy();
  });
});
