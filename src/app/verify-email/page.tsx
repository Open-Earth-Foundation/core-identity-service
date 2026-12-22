"use client";

import { Alert, Card } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthPage } from "@/components/AuthCard";

function Verify() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [message, setMessage] = useState(
    token ? "Verifying…" : "Missing verification token.",
  );
  const [kind, setKind] = useState<"info" | "good" | "critical">(
    token ? "info" : "critical",
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void fetch(`/api/auth/email/verify/?token=${encodeURIComponent(token)}`, {
      credentials: "include",
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          setKind("good");
          setMessage("Email verified. You can sign in.");
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setKind("critical");
        setMessage(data.error?.message || "Verification failed.");
      })
      .catch(() => {
        if (!cancelled) {
          setKind("critical");
          setMessage("Verification failed.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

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
        <h1 className="auth-title">Email verification</h1>
        <Alert kind={kind} title={message} />
      </Card>
    </AuthPage>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthPage>
          <p className="auth-lead">Loading…</p>
        </AuthPage>
      }
    >
      <Verify />
    </Suspense>
  );
}
