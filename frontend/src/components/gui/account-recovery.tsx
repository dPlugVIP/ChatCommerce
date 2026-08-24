"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { GuiPanel, SystemBrand, TelemetryLabel } from "@/components/gui/system";
import { Button } from "@/components/ui/button";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forgotPassword, resetPassword } from "@/lib/api/customer";

export function AccountRecovery({ mode }: { mode: "forgot" | "reset" }) {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (mode === "reset" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    try {
      if (mode === "forgot") {
        const result = await forgotPassword(email);
        setMessage(result.detail);
      } else {
        const token = search.get("token") ?? "";
        if (!token) throw new Error("Reset link is missing its token.");
        await resetPassword(token, password);
        router.push("/login?reset=complete");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="hud-grid flex min-h-screen items-center justify-center px-4 py-10">
      <GuiPanel className="w-full max-w-lg bg-background/95 p-0" label="Account recovery">
        <CardHeader className="border-b">
          <SystemBrand />
          <TelemetryLabel>{mode === "forgot" ? "Recovery request" : "Credential reset"}</TelemetryLabel>
          <CardTitle className="font-heading text-3xl font-black uppercase">
            {mode === "forgot" ? "Recover access" : "Set new password"}
          </CardTitle>
        </CardHeader>
        <CardContent className="py-8">
          <form className="space-y-6" onSubmit={submit}>
            <FieldGroup>
              {mode === "forgot" ? (
                <Field>
                  <FieldLabel htmlFor="recovery-email">Email</FieldLabel>
                  <Input id="recovery-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                </Field>
              ) : (
                <>
                  <Field>
                    <FieldLabel htmlFor="new-password">New password</FieldLabel>
                    <Input id="new-password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="confirm-password">Confirm password</FieldLabel>
                    <Input id="confirm-password" type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
                  </Field>
                </>
              )}
            </FieldGroup>
            {message ? <p className="font-mono text-xs text-secondary">{message}</p> : null}
            {error ? <p role="alert" className="font-mono text-xs text-destructive">{error}</p> : null}
            <Button className="w-full rounded-none" disabled={pending}>
              {pending ? "Processing..." : mode === "forgot" ? "Send recovery link" : "Reset password"}
            </Button>
            <Link href="/login" className="block text-center font-mono text-xs uppercase text-primary hover:underline">Return to login</Link>
          </form>
        </CardContent>
      </GuiPanel>
    </main>
  );
}
