import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TUTORIAL_STEPS } from "./createUseTutorial";
import { useTutorialWizard } from "./useTutorialWizard";

const lastIndex = TUTORIAL_STEPS.length - 1;

describe("useTutorialWizard", () => {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  const onSkip = vi.fn().mockResolvedValue(undefined);
  const setup = () =>
    renderHook(() => useTutorialWizard({ onComplete, onSkip })).result;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("最初のステップで back しても範囲外に進まない", () => {
    const result = setup();
    act(() => result.current.back());
    expect(result.current.currentIndex).toBe(0);
    expect(result.current.currentStep).toBe("welcome");

    // 内部の index が負になっていれば、1 回の next では 2 番目に届かない
    act(() => result.current.next());
    expect(result.current.currentStep).toBe("createActivity");
  });

  it("最後のステップで next しても範囲外に進まない", () => {
    const result = setup();
    for (let i = 0; i < TUTORIAL_STEPS.length + 2; i++) {
      act(() => result.current.next());
    }
    expect(result.current.currentIndex).toBe(lastIndex);
    expect(result.current.currentStep).toBe("done");

    act(() => result.current.back());
    expect(result.current.currentIndex).toBe(lastIndex - 1);
  });

  it("showSkip は最後のステップだけ false になる", () => {
    const result = setup();
    for (let i = 0; i < lastIndex; i++) {
      expect(result.current.showSkip).toBe(true);
      act(() => result.current.next());
    }
    expect(result.current.showSkip).toBe(false);
  });

  it("createActivity ではダイアログを開き、作成後に閉じて次へ進む", async () => {
    const result = setup();
    await act(() => result.current.handlePrimary());
    expect(result.current.currentStep).toBe("createActivity");

    await act(() => result.current.handlePrimary());
    expect(result.current.createActivityOpen).toBe(true);
    expect(result.current.currentStep).toBe("createActivity");

    act(() => result.current.onActivityCreated());
    expect(result.current.createActivityOpen).toBe(false);
    expect(result.current.currentStep).toBe("record");
  });

  it("作成せずにダイアログを閉じたときはステップを進めない", () => {
    const result = setup();
    act(() => result.current.next());
    act(() => result.current.openCreateActivity());
    act(() => result.current.closeCreateActivity());
    expect(result.current.createActivityOpen).toBe(false);
    expect(result.current.currentStep).toBe("createActivity");
  });

  it("done の handlePrimary で onComplete、skip で onSkip を呼ぶ", async () => {
    const result = setup();
    await act(() => result.current.skip());
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();

    for (let i = 0; i < lastIndex; i++) act(() => result.current.next());
    await act(() => result.current.handlePrimary());
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
