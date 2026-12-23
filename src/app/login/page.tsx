import { redirect } from "next/navigation";
import type { Metadata } from "next";
import SessionService from "@/backend/SessionService";
import { BrandProvider } from "@/components/BrandContext";
import { brandForReturnTo, queryValue } from "@/lib/brand";
import { safeReturnTo } from "@/lib/safe-return-to";
import LoginForm from "./LoginForm";

type Props = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/** "Sign in to Digital Service" in the tab, like the page's heading. */
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const brand = await brandForReturnTo(
    queryValue((await searchParams).returnTo),
  );
  return {
    title: brand.clientName
      ? `Sign in to ${brand.clientName}`
      : "Sign in · OpenEarth Identity",
  };
}

/** Already signed-in users skip the form and resume OAuth / account. */
export default async function LoginPage({ searchParams }: Props) {
  const returnTo = queryValue((await searchParams).returnTo);
  const session = await SessionService.current();
  if (session) {
    redirect(safeReturnTo(returnTo));
  }
  return (
    <BrandProvider brand={await brandForReturnTo(returnTo)}>
      <LoginForm />
    </BrandProvider>
  );
}
