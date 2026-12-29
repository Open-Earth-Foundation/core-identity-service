import { BrandProvider } from "@/components/BrandContext";
import { brandForApp, queryValue } from "@/lib/brand";
import ConsentForm from "./ConsentForm";

type Props = {
  searchParams: Promise<{
    client_id?: string | string[];
    redirect_uri?: string | string[];
  }>;
};

/** Consent, in the look of the app that asks. */
export default async function ConsentPage({ searchParams }: Props) {
  const params = await searchParams;
  const brand = await brandForApp(
    queryValue(params.client_id),
    queryValue(params.redirect_uri),
  );
  return (
    <BrandProvider brand={brand}>
      <ConsentForm />
    </BrandProvider>
  );
}
