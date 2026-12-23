import { useEffect, useRef } from "react";

/**
 * syncEngine.startAutoSync() の戻り値と同じシグネチャ
 */
type SyncEngine = {
  startAutoSync: () => () => void;
};

/**
 * SyncEngine のライフサイクルを管理する共通フック。
 * useRef でクリーンアップ関数を保持し、re-render 時のリスナーリークを防止する。
 */
export function useSyncEngine(
  syncEngine: SyncEngine,
  isLoggedIn: boolean,
): void {
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (isLoggedIn) {
      cleanupRef.current = syncEngine.startAutoSync();
    }
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [isLoggedIn, syncEngine]);
}
