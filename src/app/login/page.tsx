import { redirect } from "next/navigation";
import type { Metadata } from "next";
import SessionService from "@/backend/SessionService";
import { currentBrand } from "@/lib/brand";
import { safeReturnTo } from "@/lib/safe-return-to";
import LoginForm from "./LoginForm";

type Props = {
  searchParams: Promise<{ returnTo?: string }>;
};

/** "Sign in to Digital Service" in the tab, like the page's heading. */
export async function generateMetadata(): Promise<Metadata> {
  const brand = await currentBrand();
  return {
    title: brand.clientName
      ? `Sign in to ${brand.clientName}`
      : "Sign in · OpenEarth Identity",
  };
}

/** Already signed-in users skip the form and resume OAuth / account. */
export default async function LoginPage({ searchParams }: Props) {
  const session = await SessionService.current();
  if (session) {
    const params = await searchParams;
    redirect(safeReturnTo(params.returnTo));
  }
  return <LoginForm />;
}
