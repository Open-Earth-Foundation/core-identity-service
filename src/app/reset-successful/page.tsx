"use client";

import { Card } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { AuthPage } from "@/components/AuthCard";

export default function ResetSuccessfulPage() {
  return (
    <AuthPage>
      <Card
        className="auth-card"
        elevated
        footer={
          <div className="auth-footer">
            <Link href="/login/">Sign in</Link>
          </div>
        }
      >
        <h1 className="auth-title">Password updated</h1>
        <p className="auth-lead">
          Your password has been changed. You can sign in now.
        </p>
      </Card>
    </AuthPage>
  );
}
