import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';

export interface AccessibilityInputOptions {
  disabled?: boolean;
  holdDwellEnabled: boolean;
  holdMs: number;
  releaseToCommit: boolean;
  debounceMs: number;
  targetWindow?: Window | null;
  onActivate: (itemId: string) => void;
  onPreview?: (itemId: string) => void;
  onRepeatAudio?: (itemId: string) => void;
}

export const HOLD_MS_MIN = 150;
export const HOLD_MS_MAX = 600;
export const HOLD_MS_DEFAULT = 250;
export const DEBOUNCE_MS_DEFAULT = 300;

export function clampHoldMs(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return HOLD_MS_DEFAULT;
  return Math.max(HOLD_MS_MIN, Math.min(HOLD_MS_MAX, Math.round(num)));
}

export function clampDebounceMs(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEBOUNCE_MS_DEFAULT;
  return Math.max(0, Math.min(1000, Math.round(num)));
}

/**
 * Pure debounce helper reusable in tests and UI controllers.
 * Returns true if the event should be allowed (outside `ignoreRepeatMs` cooldown).
 */
export function shouldAllowRepeatActivation(
  lastActivationMs: number,
  nowMs: number,
  debounceMs: number,
): boolean {
  if (debounceMs <= 0) return true;
  return nowMs - lastActivationMs >= debounceMs;
}

/**
 * Pure RTL grid navigation helper. Given a linear grid of `totalItems` with `columns`
 * per row, computes the next focused index for Arrow keys / Home / End.
 * Skips any indices where `isBlocked(idx)` returns true (e.g. spatially masked slots).
 */
export function computeNextGridIndex(params: {
  currentIndex: number;
  totalItems: number;
  columns: number;
  key: string;
  isBlocked?: (index: number) => boolean;
}): number | null {
  const { currentIndex, totalItems, columns, key, isBlocked } = params;
  if (totalItems <= 0) return null;
  const cols = Math.max(1, columns);

  const stepFrom = (start: number, delta: number): number | null => {
    let idx = start;
    while (idx >= 0 && idx < totalItems) {
      if (!isBlocked || !isBlocked(idx)) return idx;
      idx += delta;
    }
    return null;
  };

  // In RTL: ArrowLeft moves forward (next column), ArrowRight moves backward (prev column)
  switch (key) {
    case 'ArrowLeft':
      return stepFrom(Math.min(totalItems - 1, currentIndex + 1), 1);
    case 'ArrowRight':
      return stepFrom(Math.max(0, currentIndex - 1), -1);
    case 'ArrowDown': {
      const target = currentIndex + cols;
      if (target >= totalItems) return null;
      return stepFrom(target, 1) ?? stepFrom(target, -1);
    }
    case 'ArrowUp': {
      const target = currentIndex - cols;
      if (target < 0) return null;
      return stepFrom(target, -1) ?? stepFrom(target, 1);
    }
    case 'Home':
      return stepFrom(0, 1);
    case 'End':
      return stepFrom(totalItems - 1, -1);
    default:
      return null;
  }
}

/**
 * Unified motor accessibility controller for AAC grids:
 * - Hold Dwell (`holdDwellEnabled`, `holdMs` 150–600ms with live 0..1 progress)
 * - Release-to-Commit (`releaseToCommit` preview on drag, commit on release, cancel on out-of-bounds)
 * - Debounce (`debounceMs` duplicate touch/click/key suppression)
 */
export function useAccessibilityInputController({
  disabled = false,
  holdDwellEnabled,
  holdMs,
  releaseToCommit,
  debounceMs,
  targetWindow,
  onActivate,
  onPreview,
  onRepeatAudio,
}: AccessibilityInputOptions) {
  const [holdingId, setHoldingId] = useState<string | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const lastActivateAtRef = useRef<number>(0);
  const lastPreviewedIdRef = useRef<string | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTargetIdRef = useRef<string | null>(null);
  const committedInCurrentGestureRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearHoldVisuals = useCallback(() => {
    if (holdTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (rafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHoldingId(null);
    setHoldProgress(0);
  }, []);

  const cancelGesture = useCallback(() => {
    clearHoldVisuals();
    activePointerIdRef.current = null;
    activeTargetIdRef.current = null;
    lastPreviewedIdRef.current = null;
    committedInCurrentGestureRef.current = false;
    setPreviewId(null);
  }, [clearHoldVisuals]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(holdTimerRef.current);
      }
      if (rafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const tryActivate = useCallback(
    (itemId: string) => {
      if (disabled) return false;
      const now = Date.now();
      if (!shouldAllowRepeatActivation(lastActivateAtRef.current, now, debounceMs)) {
        return false;
      }
      lastActivateAtRef.current = now;
      onActivate(itemId);
      return true;
    },
    [debounceMs, disabled, onActivate],
  );

  const startHoldTimer = useCallback(
    (itemId: string) => {
      clearHoldVisuals();
      const duration = clampHoldMs(holdMs);
      const startedAt = performance.now();
      setHoldingId(itemId);
      setHoldProgress(0);

      const tick = () => {
        const elapsed = performance.now() - startedAt;
        const pct = Math.max(0, Math.min(1, elapsed / duration));
        setHoldProgress(pct);
        if (pct < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        }
      };

      if (typeof window !== 'undefined') {
        rafRef.current = window.requestAnimationFrame(tick);
        holdTimerRef.current = window.setTimeout(() => {
          committedInCurrentGestureRef.current = true;
          clearHoldVisuals();
          setPreviewId(null);
          tryActivate(itemId);
        }, duration);
      }
    },
    [clearHoldVisuals, holdMs, tryActivate],
  );

  const getPointerHandlers = useCallback(
    (itemId: string) => ({
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (disabled) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;

        activePointerIdRef.current = e.pointerId;
        activeTargetIdRef.current = itemId;
        committedInCurrentGestureRef.current = false;

        if (releaseToCommit) {
          setPreviewId(itemId);
          if (lastPreviewedIdRef.current !== itemId) {
            lastPreviewedIdRef.current = itemId;
            onPreview?.(itemId);
          }
        }

        if (holdDwellEnabled) {
          startHoldTimer(itemId);
        }
      },

      onPointerEnter: () => {
        if (disabled || !releaseToCommit) return;
        if (activePointerIdRef.current === null) return;
        activeTargetIdRef.current = itemId;
        setPreviewId(itemId);
        if (lastPreviewedIdRef.current !== itemId) {
          lastPreviewedIdRef.current = itemId;
          onPreview?.(itemId);
        }
        if (holdDwellEnabled && !committedInCurrentGestureRef.current) {
          startHoldTimer(itemId);
        }
      },

      onPointerLeave: () => {
        if (activeTargetIdRef.current === itemId) {
          if (holdDwellEnabled) {
            clearHoldVisuals();
          }
          if (releaseToCommit) {
            activeTargetIdRef.current = null;
            setPreviewId(null);
          }
        }
      },

      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        if (disabled) {
          cancelGesture();
          return;
        }
        const wasMatchingTarget = activeTargetIdRef.current === itemId;
        const alreadyCommitted = committedInCurrentGestureRef.current;

        if (releaseToCommit) {
          e.preventDefault();
          if (wasMatchingTarget && !alreadyCommitted && !holdDwellEnabled) {
            committedInCurrentGestureRef.current = true;
            tryActivate(itemId);
          }
          cancelGesture();
          return;
        }

        if (holdDwellEnabled) {
          e.preventDefault();
          // If released before dwell completed, cancel without accidental activation
          cancelGesture();
          return;
        }

        // Standard mode: let normal onClick handle activation (via tryActivate), clear refs
        activePointerIdRef.current = null;
        activeTargetIdRef.current = null;
      },

      onPointerCancel: () => {
        cancelGesture();
      },

      onClick: (e: { detail?: number }) => {
        if (disabled) return;
        // Skip synthetic browser click if releaseToCommit or holdDwell already handled this pointer interaction
        if (releaseToCommit || holdDwellEnabled) {
          // Allow keyboard activation (`detail === 0`) directly
          if (e.detail === 0) {
            tryActivate(itemId);
          }
          return;
        }
        tryActivate(itemId);
      },

      onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
        if (disabled) return;
        if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          onRepeatAudio?.(itemId);
        }
      },
    }),
    [
      cancelGesture,
      clearHoldVisuals,
      disabled,
      holdDwellEnabled,
      onPreview,
      onRepeatAudio,
      releaseToCommit,
      startHoldTimer,
      tryActivate,
    ],
  );

  // Clean up lingering pointer state if user releases outside any grid button
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onGlobalUp = () => {
      if (activePointerIdRef.current !== null || holdingId !== null) {
        cancelGesture();
      }
    };
    window.addEventListener('pointerup', onGlobalUp);
    window.addEventListener('pointercancel', onGlobalUp);
    if (targetWindow && targetWindow !== window) {
      targetWindow.addEventListener('pointerup', onGlobalUp);
      targetWindow.addEventListener('pointercancel', onGlobalUp);
    }
    return () => {
      window.removeEventListener('pointerup', onGlobalUp);
      window.removeEventListener('pointercancel', onGlobalUp);
      if (targetWindow && targetWindow !== window) {
        targetWindow.removeEventListener('pointerup', onGlobalUp);
        targetWindow.removeEventListener('pointercancel', onGlobalUp);
      }
    };
  }, [cancelGesture, holdingId, targetWindow]);

  return {
    holdingId,
    holdProgress,
    previewId,
    cancelGesture,
    getPointerHandlers,
  };
}
