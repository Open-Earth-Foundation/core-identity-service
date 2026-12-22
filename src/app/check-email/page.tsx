"use client";

import { Card } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { AuthPage } from "@/components/AuthCard";

export default function CheckEmailPage() {
  return (
    <AuthPage>
      <Card
        className="auth-card"
        elevated
        footer={
          <div className="auth-footer">
            <Link href="/login/">Back to sign in</Link>
          </div>
        }
      >
        <h1 className="auth-title">Check your email</h1>
        <p className="auth-lead">
          If we need anything from you, a message is on its way. The link expires
          in one hour.
        </p>
      </Card>
    </AuthPage>
  );
}
