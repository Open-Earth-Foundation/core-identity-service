import Link from "next/link";
import { AuthPage, AuthPanel } from "@/components/AuthCard";
import { BrandProvider } from "@/components/BrandContext";
import { brandForReturnTo, queryValue } from "@/lib/brand";
import { withReturnTo } from "@/lib/safe-return-to";

type Props = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/**
 * After create an account or forgot password. Keeps ?returnTo=, so "Back to
 * sign in" still leads back to the app that sent the person.
 */
export default async function CheckEmailPage({ searchParams }: Props) {
  const returnTo = queryValue((await searchParams).returnTo);
  return (
    <BrandProvider brand={await brandForReturnTo(returnTo)}>
      <AuthPage>
        <AuthPanel
          footer={
            <Link href={withReturnTo("/login/", returnTo)}>
              Back to sign in
            </Link>
          }
        >
          <h1 className="auth-title">Check your email</h1>
          <p className="auth-lead">
            If we need anything from you, a message is on its way. The link
            expires in one hour.
          </p>
        </AuthPanel>
      </AuthPage>
    </BrandProvider>
  );
}
