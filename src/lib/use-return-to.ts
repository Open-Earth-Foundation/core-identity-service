"use client";

import { useSearchParams } from "next/navigation";

/**
 * Keeps ?returnTo= on links between sign-in, create an account and forgot
 * password, so the person still ends up back in the app that sent them.
 */
export function useWithReturnTo(): (path: string) => string {
  const returnTo = useSearchParams().get("returnTo");
  return (path) =>
    returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path;
}
