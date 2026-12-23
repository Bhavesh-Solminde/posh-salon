"use client";

import { useEffect, useState } from "react";

const NUDGE_MS = 250;

/**
 * Keeps a pending server action from hanging after it has already succeeded.
 *
 * An action's result and the page refresh from `revalidatePath` commit together
 * in one React transition. The React build bundled with Next 15.5.21 can lose
 * that transition's wake-up: `pingSuspendedRoot` discards a ping that arrives
 * mid-render, so the finished work waits for the next unrelated update — and the
 * form sits on "Saving…" although the row is saved. Any ordinary state update
 * makes React retry, so supply one regularly while the action is pending.
 *
 * Call this wherever `useFormStatus`, `useActionState` or `useTransition` wraps
 * a server action. Remove it once Next ships a React without the bug.
 */
export function useTransitionNudge(pending: boolean) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setTick((n) => n + 1), NUDGE_MS);
    return () => clearInterval(timer);
  }, [pending]);
}
