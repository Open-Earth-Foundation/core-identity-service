import type { Metadata } from "next";
import { planEndSession } from "@/backend/oauth/EndSessionService";
import SessionService from "@/backend/SessionService";
import { BrandProvider } from "@/components/BrandContext";
import { brandForApp, queryValue } from "@/lib/brand";
import { pageIssuer } from "@/lib/page-issuer";
import SignOutForm from "./SignOutForm";

export const metadata: Metadata = {
  title: "Sign out · OpenEarth Identity",
};

type Props = {
  searchParams: Promise<{
    client_id?: string | string[];
    post_logout_redirect_uri?: string | string[];
    state?: string | string[];
  }>;
};

/**
 * Asks before signing out, when an app asked without proof that the person
 * did (GET /oauth/end-session/). In the look of that app.
 */
export default async function SignOutPage({ searchParams }: Props) {
  const params = await searchParams;
  const request = {
    client_id: queryValue(params.client_id) ?? null,
    post_logout_redirect_uri:
      queryValue(params.post_logout_redirect_uri) ?? null,
    state: queryValue(params.state) ?? null,
  };
  const brand = await brandForApp(
    request.client_id ?? undefined,
    request.post_logout_redirect_uri ?? undefined,
  );
  const [plan, session] = await Promise.all([
    planEndSession(request, await pageIssuer()),
    SessionService.current(),
  ]);

  return (
    <BrandProvider brand={brand}>
      <SignOutForm
        request={request}
        continueUrl={plan.redirectUrl}
        signedInAs={session ? (session.email ?? session.name ?? "") : null}
      />
    </BrandProvider>
  );
}
