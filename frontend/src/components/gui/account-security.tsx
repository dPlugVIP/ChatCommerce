"use client";

import { KeyRoundIcon, LogOutIcon, ShieldCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  changeAdminPassword,
  getAdminSessions,
  revokeAdminSession,
  type AccountSession,
} from "@/lib/api/admin";

export function AccountSecurity() {
  const router = useRouter();
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    getAdminSessions().then(setSessions).catch(() => toast.error("Unable to load active sessions."));
  }, []);

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setPending(true);
    try {
      await changeAdminPassword(currentPassword, newPassword);
      toast.success("Password changed. Sign in again on this device.");
      router.push("/login");
      router.refresh();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Unable to change password.");
    } finally {
      setPending(false);
    }
  }

  async function revoke(session: AccountSession) {
    try {
      await revokeAdminSession(session.id);
      if (session.current) {
        router.push("/login");
        router.refresh();
        return;
      }
      setSessions((current) => current.filter((item) => item.id !== session.id));
      toast.success("Session revoked.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Unable to revoke session.");
    }
  }

  return (
    <Card className="rounded-none">
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 font-heading uppercase"><ShieldCheckIcon /> Account security</CardTitle>
        <CardDescription>Rotate the administrator password and revoke active access tokens.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <form className="space-y-5" onSubmit={changePassword}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="current-admin-password">Current password</FieldLabel>
              <Input id="current-admin-password" type="password" required minLength={8} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-admin-password">New password</FieldLabel>
              <Input id="new-admin-password" type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm-admin-password">Confirm new password</FieldLabel>
              <Input id="confirm-admin-password" type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </Field>
          </FieldGroup>
          <Button type="submit" variant="outline" className="rounded-none" disabled={pending}>
            <KeyRoundIcon data-icon="inline-start" /> {pending ? "Rotating..." : "Change password"}
          </Button>
        </form>
        <div className="space-y-3">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">Active sessions</p>
          {sessions.map((session) => (
            <div key={session.id} className="flex flex-col justify-between gap-3 border border-border p-4 sm:flex-row sm:items-center">
              <div className="font-mono text-xs">
                <p>{session.current ? "Current session" : "Authenticated session"}</p>
                <p className="mt-1 text-muted-foreground">Expires {new Date(session.expires_at).toLocaleString()}</p>
              </div>
              <Button type="button" size="sm" variant="ghost" className="rounded-none" onClick={() => void revoke(session)}>
                <LogOutIcon data-icon="inline-start" /> Revoke
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
