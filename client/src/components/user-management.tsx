import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Check, Copy, KeyRound, Loader2, RefreshCw, Shield, ShieldCheck, UserRound, UserRoundX } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useRenewLiveSession } from "@/lib/live";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ManagedUser = {
  id: number;
  email: string;
  displayName: string;
  role: "admin" | "user";
  isActive: boolean;
  teamId: number | null;
};

type UserAction = "promote" | "demote" | "deactivate" | "reactivate";

type PasswordResetResult = {
  user: ManagedUser;
  temporaryPassword: string;
  message: string;
};

const usersKey = ["/api/admin/users"];
const authKey = ["/api/auth/me"];

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const renewLiveSession = useRenewLiveSession();
  const [confirmResetUser, setConfirmResetUser] = useState<ManagedUser | null>(null);
  const [issuedReset, setIssuedReset] = useState<PasswordResetResult | null>(null);
  const [copied, setCopied] = useState(false);

  const {
    data: users,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<ManagedUser[]>({ queryKey: usersKey });

  const activeAdminCount = useMemo(
    () => users?.filter((managedUser) => managedUser.isActive && managedUser.role === "admin").length ?? 0,
    [users],
  );

  const actionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: number; action: UserAction }) => {
      const response = await apiRequest("PATCH", `/api/admin/users/${id}`, { action });
      return (await response.json()) as ManagedUser;
    },
    onSuccess: async (_updatedUser, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKey }),
        queryClient.invalidateQueries({ queryKey: ["/api/users"] }),
        queryClient.invalidateQueries({
          predicate: (query) => {
            const key = query.queryKey[0];
            return typeof key === "string" && (key.startsWith("/api/admin/") || key.startsWith("/api/auth/"));
          },
        }),
      ]);
      if (variables.id === currentUser?.id) {
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[0] !== authKey[0],
        });
        await queryClient.invalidateQueries({ queryKey: authKey });
        await queryClient.refetchQueries({ queryKey: authKey, type: "active" });
      }
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (targetUser: ManagedUser) => {
      const response = await fetch(`/api/admin/users/${targetUser.id}/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Password-Reset": "1",
        },
        body: JSON.stringify({}),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          typeof body?.message === "string"
            ? body.message
            : "Could not reset this password. Please try again.",
        );
      }
      return body as PasswordResetResult;
    },
    onSuccess: (result) => {
      if (result.user.id === currentUser?.id) {
        renewLiveSession();
      }
      setConfirmResetUser(null);
      setCopied(false);
      setIssuedReset(result);
    },
  });

  function openResetConfirmation(managedUser: ManagedUser) {
    resetPasswordMutation.reset();
    setConfirmResetUser(managedUser);
  }

  function closeConfirmation() {
    if (resetPasswordMutation.isPending) return;
    resetPasswordMutation.reset();
    setConfirmResetUser(null);
  }

  function closeIssuedReset() {
    setIssuedReset(null);
    setCopied(false);
  }

  async function copyTemporaryPassword() {
    if (!issuedReset) return;
    try {
      await navigator.clipboard.writeText(issuedReset.temporaryPassword);
      setCopied(true);
      toast({
        title: "Temporary password copied",
        description: `Send it securely to ${issuedReset.user.displayName}.`,
      });
    } catch {
      toast({
        title: "Copy unavailable",
        description: "Select the temporary password field and copy it manually.",
        variant: "destructive",
      });
    }
  }

  function runAction(managedUser: ManagedUser, action: UserAction) {
    if (action === "deactivate") {
      const consequence = managedUser.id === currentUser?.id
        ? "You will be signed out and lose access to the workspace."
        : `${managedUser.displayName} will lose access to the workspace until reactivated.`;
      if (!window.confirm(`Deactivate ${managedUser.displayName}? ${consequence}`)) return;
    }
    if (action === "demote") {
      const consequence = managedUser.id === currentUser?.id
        ? "Your admin access will be removed and this page may no longer be available."
        : `${managedUser.displayName} will lose admin access.`;
      if (!window.confirm(`Demote ${managedUser.displayName} to user? ${consequence}`)) return;
    }
    actionMutation.mutate({ id: managedUser.id, action });
  }

  return (
    <section className="border border-border rounded-[2px] bg-card overflow-hidden" aria-labelledby="user-management-title">
      <div className="px-5 py-4 border-b border-border bg-muted/20 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-[2px] border border-primary/30 bg-primary/10 p-2 text-brand">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 id="user-management-title" className="font-display text-lg font-bold uppercase tracking-tight">User management</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Manage workspace access and administrator privileges.</p>
          </div>
        </div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
          {users ? `${users.length} ${users.length === 1 ? "member" : "members"}` : "Workspace members"}
        </span>
      </div>

      {actionMutation.isError && (
        <div role="alert" className="mx-5 mt-4 flex gap-2 rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-3 text-sm text-destructive">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{actionMutation.error instanceof Error ? actionMutation.error.message : "The user update failed. Please try again."}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-5 space-y-3" aria-label="Loading users" role="status">
          <div className="h-14 rounded-[2px] bg-muted/60 animate-pulse" />
          <div className="h-14 rounded-[2px] bg-muted/60 animate-pulse" />
          <div className="sr-only">Loading workspace members</div>
        </div>
      ) : isError ? (
        <div className="p-6 text-center">
          <AlertCircle className="w-6 h-6 mx-auto mb-2 text-destructive" aria-hidden="true" />
          <p className="text-sm font-medium">Could not load workspace members</p>
          <p className="mt-1 text-sm text-muted-foreground">{error instanceof Error ? error.message : "Please try again."}</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="mt-4 inline-flex items-center gap-2 rounded-[2px] border border-border px-3 py-2 font-mono text-xs font-bold uppercase tracking-[0.06em] hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : users?.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <UserRound className="w-7 h-7 mx-auto mb-2 text-muted-foreground/60" aria-hidden="true" />
          <p className="text-sm font-medium">No members to manage</p>
          <p className="text-sm text-muted-foreground mt-1">Workspace users will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {users?.map((managedUser) => {
            const isSelf = managedUser.id === currentUser?.id;
            const lastActiveAdmin = managedUser.isActive && managedUser.role === "admin" && activeAdminCount <= 1;
            const rowBusy = actionMutation.isPending && actionMutation.variables?.id === managedUser.id;
            return (
              <article
                key={managedUser.id}
                data-testid={`user-row-${managedUser.id}`}
                className="px-5 py-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`h-9 w-9 rounded-[2px] border flex items-center justify-center shrink-0 font-mono text-xs font-bold ${managedUser.isActive ? "border-primary/30 bg-primary/10 text-brand" : "border-border bg-muted text-muted-foreground"}`}>
                    <span aria-hidden="true">
                      {(managedUser.displayName || managedUser.email).slice(0, 1).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">
                      {managedUser.displayName}
                      {isSelf && <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">(you)</span>}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground truncate">{managedUser.email}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
                  <div className="flex items-center gap-2">
                    {managedUser.role === "admin" ? (
                      <span className="inline-flex items-center gap-1 rounded-[2px] border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-brand">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" /> Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-[2px] border border-border bg-muted px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                        <UserRound className="w-3 h-3" aria-hidden="true" /> User
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.06em] ${managedUser.isActive ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}`}>
                      <span className={`h-1.5 w-1.5 rounded-[1px] ${managedUser.isActive ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted-foreground/50"}`} />
                      {managedUser.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`button-reset-password-${managedUser.id}`}
                      aria-label={`Reset password for ${managedUser.displayName}`}
                      title={!managedUser.isActive ? "Reactivate this account before resetting its password." : undefined}
                      aria-describedby={!managedUser.isActive ? `inactive-reset-${managedUser.id}` : undefined}
                      onClick={() => openResetConfirmation(managedUser)}
                      disabled={!managedUser.isActive || actionMutation.isPending || resetPasswordMutation.isPending}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] hover:bg-muted disabled:opacity-50"
                    >
                      <KeyRound className="w-3 h-3" aria-hidden="true" />
                      Reset password
                    </button>
                    {managedUser.role === "user" ? (
                      <button
                        type="button"
                        data-testid={`button-promote-user-${managedUser.id}`}
                        aria-label={`Promote ${managedUser.displayName} to admin`}
                        onClick={() => runAction(managedUser, "promote")}
                        disabled={!managedUser.isActive || actionMutation.isPending || resetPasswordMutation.isPending}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] hover:bg-muted disabled:opacity-50"
                      >
                        {rowBusy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <ShieldCheck className="w-3 h-3" aria-hidden="true" />}
                        Promote
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`button-demote-user-${managedUser.id}`}
                        aria-label={`Demote ${managedUser.displayName} to user`}
                        title={lastActiveAdmin ? "At least one active administrator must remain." : undefined}
                        aria-describedby={lastActiveAdmin ? `last-admin-${managedUser.id}` : undefined}
                        onClick={() => runAction(managedUser, "demote")}
                        disabled={lastActiveAdmin || actionMutation.isPending || resetPasswordMutation.isPending}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] hover:bg-muted disabled:opacity-50"
                      >
                        {rowBusy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <UserRoundX className="w-3 h-3" aria-hidden="true" />}
                        Demote
                      </button>
                    )}
                    {managedUser.isActive ? (
                      <button
                        type="button"
                        data-testid={`button-deactivate-user-${managedUser.id}`}
                        aria-label={`Deactivate ${managedUser.displayName}`}
                        title={lastActiveAdmin ? "At least one active administrator must remain." : undefined}
                        aria-describedby={lastActiveAdmin ? `last-admin-${managedUser.id}` : undefined}
                        onClick={() => runAction(managedUser, "deactivate")}
                        disabled={lastActiveAdmin || actionMutation.isPending || resetPasswordMutation.isPending}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[#eb6b7e]/40 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-destructive hover:bg-[#eb6b7e]/10 disabled:opacity-50"
                      >
                        {rowBusy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <UserRoundX className="w-3 h-3" aria-hidden="true" />}
                        Deactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`button-reactivate-user-${managedUser.id}`}
                        aria-label={`Reactivate ${managedUser.displayName}`}
                        onClick={() => runAction(managedUser, "reactivate")}
                        disabled={actionMutation.isPending || resetPasswordMutation.isPending}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] hover:bg-muted disabled:opacity-50"
                      >
                        {rowBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" aria-hidden="true" />}
                        Reactivate
                      </button>
                    )}
                  </div>
                </div>
                {!managedUser.isActive && (
                  <span id={`inactive-reset-${managedUser.id}`} className="sr-only">
                    Inactive accounts cannot have their password reset. Reactivate the account first.
                  </span>
                )}
                {lastActiveAdmin && (
                  <span id={`last-admin-${managedUser.id}`} className="sr-only">
                    At least one active administrator must remain, so this action is unavailable.
                  </span>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={!!confirmResetUser} onOpenChange={(open) => { if (!open) closeConfirmation(); }}>
        <DialogContent data-testid="dialog-confirm-reset-password">
          <DialogHeader>
            <DialogTitle>Reset password for {confirmResetUser?.displayName}?</DialogTitle>
            <DialogDescription>
              This will immediately replace the current password for{" "}
              <span className="font-medium text-foreground">{confirmResetUser?.email}</span>{" "}
              with a new one-time temporary password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              {confirmResetUser?.id === currentUser?.id
                ? "Your other active sessions and personal assistant authorizations will be revoked. This browser session will stay signed in so you can copy the temporary password."
                : `${confirmResetUser?.displayName} will be signed out of all active sessions and their personal assistant authorizations will be revoked.`}
            </p>
            <p>
              You will see the temporary password once after confirming so you can copy and send it manually.
            </p>
          </div>
          {resetPasswordMutation.isError && (
            <div role="alert" className="flex gap-2 rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-3 text-sm text-destructive">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {resetPasswordMutation.error instanceof Error
                  ? resetPasswordMutation.error.message
                  : "Could not reset this password. Please try again."}
              </span>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={closeConfirmation}
              disabled={resetPasswordMutation.isPending}
              data-testid="button-cancel-reset-password"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => { if (confirmResetUser) resetPasswordMutation.mutate(confirmResetUser); }}
              disabled={resetPasswordMutation.isPending}
              data-testid="button-confirm-reset-password"
            >
              {resetPasswordMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                  Resetting…
                </>
              ) : (
                "Confirm reset"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!issuedReset} onOpenChange={(open) => { if (!open) closeIssuedReset(); }}>
        <DialogContent
          data-testid="dialog-temporary-password"
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Temporary password created</DialogTitle>
            <DialogDescription>
              Copy and send this temporary password to{" "}
              <span className="font-medium text-foreground">{issuedReset?.user.displayName}</span>{" "}
              ({issuedReset?.user.email}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={issuedReset?.temporaryPassword ?? ""}
                aria-label="Temporary password"
                data-testid="input-temporary-password"
                onFocus={(event) => event.target.select()}
                className="flex-1 rounded-[2px] border border-input bg-muted/40 px-3 py-2 font-mono text-sm tracking-wide text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <Button
                type="button"
                variant="outline"
                onClick={copyTemporaryPassword}
                data-testid="button-copy-temporary-password"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 mr-1.5 text-emerald-600" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Shown once only. After you close this dialog, this temporary password cannot be viewed again.
              Ask {issuedReset?.user.displayName} to change it in Settings after signing in.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={closeIssuedReset}
              data-testid="button-close-temporary-password"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}