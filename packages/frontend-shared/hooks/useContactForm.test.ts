import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONTACT_SUCCESS_DELAY_MS,
  type UseContactFormOptions,
  useContactForm,
} from "./useContactForm";

const messages = { rateLimitError: "rate-limit", genericError: "generic" };

describe("useContactForm", () => {
  const submit = vi.fn<UseContactFormOptions["submit"]>();
  const onSuccess = vi.fn();
  const setup = () =>
    renderHook(() => useContactForm({ submit, onSuccess, messages })).result;

  beforeEach(() => {
    vi.useFakeTimers();
    submit.mockReset();
    onSuccess.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { name: "429", status: 429, expected: "rate-limit" },
    { name: "400", status: 400, expected: "generic" },
    { name: "500", status: 500, expected: "generic" },
  ])("$name のときは $expected のエラーになる", async ({
    status,
    expected,
  }) => {
    submit.mockResolvedValue({ ok: false, status });
    const result = setup();
    await act(() => result.current.handleSubmit());

    expect(result.current.error).toBe(expected);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
    act(() => vi.advanceTimersByTime(CONTACT_SUCCESS_DELAY_MS));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("通信に失敗したときは generic のエラーになる", async () => {
    submit.mockRejectedValue(new Error("network"));
    const result = setup();
    await act(() => result.current.handleSubmit());

    expect(result.current.error).toBe("generic");
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
    act(() => vi.advanceTimersByTime(CONTACT_SUCCESS_DELAY_MS));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("成功したときは isSuccess になり、待ち時間の後に onSuccess を呼ぶ", async () => {
    submit.mockResolvedValue({ ok: true, status: 200 });
    const result = setup();
    await act(() => result.current.handleSubmit());

    expect(result.current.isSuccess).toBe(true);
    expect(result.current.error).toBe("");
    expect(result.current.isSubmitting).toBe(false);

    act(() => vi.advanceTimersByTime(CONTACT_SUCCESS_DELAY_MS - 1));
    expect(onSuccess).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("送信中は isSubmitting になり、再送信で前回のエラーを消す", async () => {
    submit.mockResolvedValueOnce({ ok: false, status: 500 });
    const result = setup();
    await act(() => result.current.handleSubmit());
    expect(result.current.error).toBe("generic");

    const response = Promise.withResolvers<{ ok: boolean; status: number }>();
    submit.mockReturnValueOnce(response.promise);
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.handleSubmit();
    });
    expect(result.current.isSubmitting).toBe(true);
    expect(result.current.error).toBe("");

    await act(async () => {
      response.resolve({ ok: true, status: 200 });
      await pending;
    });
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.isSuccess).toBe(true);
  });

  it("入力値を送り、未選択のカテゴリは送らない", async () => {
    submit.mockResolvedValue({ ok: false, status: 500 });
    const result = setup();
    act(() => {
      result.current.setEmail("a@example.com");
      result.current.setBody("hello");
    });
    expect(result.current.charCount).toBe(5);
    await act(() => result.current.handleSubmit());
    expect(submit).toHaveBeenLastCalledWith({
      email: "a@example.com",
      body: "hello",
    });

    act(() => result.current.setCategory("bug_report"));
    await act(() => result.current.handleSubmit());
    expect(submit).toHaveBeenLastCalledWith({
      email: "a@example.com",
      body: "hello",
      category: "bug_report",
    });
  });
});
