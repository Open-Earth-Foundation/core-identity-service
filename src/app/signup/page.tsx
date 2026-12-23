import { BrandProvider } from "@/components/BrandContext";
import { brandForReturnTo, queryValue } from "@/lib/brand";
import SignupForm from "./SignupForm";

type Props = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/** Create an account, in the look of the app the person will return to. */
export default async function SignupPage({ searchParams }: Props) {
  const returnTo = queryValue((await searchParams).returnTo);
  return (
    <BrandProvider brand={await brandForReturnTo(returnTo)}>
      <SignupForm />
    </BrandProvider>
  );
}
