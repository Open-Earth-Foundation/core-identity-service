import { BrandProvider } from "@/components/BrandContext";
import { brandForReturnTo, queryValue } from "@/lib/brand";
import ForgotPasswordForm from "./ForgotPasswordForm";

type Props = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

/** Forgot password, in the look of the app the person will return to. */
export default async function ForgotPasswordPage({ searchParams }: Props) {
  const returnTo = queryValue((await searchParams).returnTo);
  return (
    <BrandProvider brand={await brandForReturnTo(returnTo)}>
      <ForgotPasswordForm />
    </BrandProvider>
  );
}
