"use client";

import Link from "next/link";
import { AuthPage, AuthPanel } from "@/components/AuthCard";

export default function CheckEmailPage() {
  return (
    <AuthPage>
      <AuthPanel footer={<Link href="/login/">Back to sign in</Link>}>
        <h1 className="auth-title">Check your email</h1>
        <p className="auth-lead">
          If we need anything from you, a message is on its way. The link
          expires in one hour.
        </p>
      </AuthPanel>
    </AuthPage>
  );
}
