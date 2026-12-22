"use client";

import { Button, Card } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { AuthPage } from "@/components/AuthCard";

export function HomeUnauthenticated() {
  return (
    <AuthPage identityOnly>
      <Card
        className="auth-card"
        elevated
        footer={
          <div className="auth-footer">
            <Link href="/signup/">Create an account</Link>
          </div>
        }
      >
        <h1 className="auth-title">Sign in to continue</h1>
        <p className="auth-lead">
          One account for every app that uses OpenEarth Identity. Sign in to
          change your password or set up two-factor authentication.
        </p>
        <Button className="auth-submit" nativeButton={false} render={<Link href="/login/" />}>
          Sign in
        </Button>
      </Card>
    </AuthPage>
  );
}
