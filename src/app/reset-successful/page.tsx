"use client";

import Link from "next/link";
import { AuthPage, AuthPanel } from "@/components/AuthCard";

export default function ResetSuccessfulPage() {
  return (
    <AuthPage>
      <AuthPanel footer={<Link href="/login/">Sign in</Link>}>
        <h1 className="auth-title">Password updated</h1>
        <p className="auth-lead">
          Your password has been changed. You can sign in now.
        </p>
      </AuthPanel>
    </AuthPage>
  );
}
