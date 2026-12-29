"use client";

import { useSearchParams } from "next/navigation";
import { withReturnTo } from "@/lib/safe-return-to";

/**
 * Keeps ?returnTo= on links between sign-in, create an account and forgot
 * password, so the person still ends up back in the app that sent them.
 */
export function useWithReturnTo(): (path: string) => string {
  const returnTo = useSearchParams().get("returnTo");
  return (path) => withReturnTo(path, returnTo);
}
