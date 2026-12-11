import { useId, useRef, useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useRenewLiveSession } from "@/lib/live";

export function PasswordSettings() {
  const id = useId();
  const { toast } = useToast();
  const renewLiveSession = useRenewLiveSession();
  const [expanded, setExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const resetButton = useRef<HTMLButtonElement>(null);

  function clearAndClose() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmation("");
    setError("");
    setExpanded(false);
    resetButton.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");

    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Your new password must contain at least 8 characters.");
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError("Your new password must be no more than 72 UTF-8 bytes. Try a shorter password; some characters use more than one byte.");
      return;
    }
    if (newPassword !== confirmation) {
      setError("The new passwords do not match.");
      return;
    }

    submitting.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Password-Change": "1",
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          typeof body?.message === "string"
            ? body.message
            : "Could not update your password. Please try again.",
        );
      }
      renewLiveSession();
      clearAndClose();
      toast({
        title: "Password updated",
        description: "Your other sessions and assistant authorizations have been invalidated. Your current session remains signed in.",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update your password. Please try again.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="mt-8">
      <h2 id={`${id}-heading`} className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        Password
      </h2>
      <div className="rounded-[2px] border border-border bg-card p-5 text-card-foreground sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-primary/30 bg-primary/10 text-brand">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-lg font-bold uppercase tracking-tight">Account security</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Change your password to keep your personal account secure.
            </p>
            <Button
              ref={resetButton}
              type="button"
              variant="outline"
              className="mt-3"
              onClick={() => setExpanded(true)}
              aria-expanded={expanded}
              aria-controls={`${id}-form`}
              disabled={expanded || pending}
              data-testid="button-reset-password"
            >
              Reset password
            </Button>
          </div>
        </div>

        {expanded && (
          <form
            id={`${id}-form`}
            className="mt-5 space-y-4 border-t border-border pt-5"
            onSubmit={handleSubmit}
            noValidate
            aria-busy={pending}
            aria-describedby={error ? `${id}-error` : undefined}
          >
            <p id={`${id}-help`} className="text-sm leading-relaxed text-muted-foreground">
              Use at least 8 characters and no more than 72 UTF-8 bytes. Updating your
              password signs out other sessions and revokes assistant authorizations.
              This session stays signed in.
            </p>
            <div className="space-y-2">
              <Label htmlFor={`${id}-current`}>Current password</Label>
              <Input
                id={`${id}-current`}
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                disabled={pending}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                data-testid="input-current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-new`}>New password</Label>
              <Input
                id={`${id}-new`}
                name="newPassword"
                type="password"
                autoComplete="new-password"
                aria-describedby={`${id}-help`}
                minLength={8}
                required
                disabled={pending}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                data-testid="input-new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-confirm`}>Confirm new password</Label>
              <Input
                id={`${id}-confirm`}
                name="confirmNewPassword"
                type="password"
                autoComplete="new-password"
                required
                disabled={pending}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                data-testid="input-confirm-new-password"
              />
            </div>
            {error && (
              <p id={`${id}-error`} role="alert" className="break-words text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending} data-testid="button-save-password">
                {pending ? "Updating password…" : "Update password"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={clearAndClose}
                data-testid="button-cancel-password"
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
