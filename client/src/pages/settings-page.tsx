import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, PanelLeft, Plug, Settings, ShieldCheck } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { PasswordSettings } from "@/components/password-settings";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export default function SettingsPage() {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);
  const { user } = useAuth();

  return (
    <div className="flex min-h-[100dvh] bg-transparent">
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-foreground/20 md:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close sidebar overlay"
        />
      )}
      <div
        id="settings-sidebar"
        className={open ? "fixed inset-y-0 left-0 z-50 flex md:sticky md:top-0 md:z-auto md:h-[100dvh]" : "hidden"}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <AppSidebar open={open} onToggle={setOpen} activePage="settings" />
      </div>
      <div className="min-w-0 flex-1">
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-card/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setOpen((current) => !current)}
              aria-label={open ? "Close sidebar" : "Open sidebar"}
              aria-expanded={open}
              aria-controls="settings-sidebar"
              data-testid="button-settings-sidebar"
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.1em]">
              <Settings className="h-4 w-4 text-brand" aria-hidden="true" />
              Settings
            </span>
          </div>
          {user?.displayName && (
            <span className="min-w-0 break-words font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Personal settings · {user.displayName}
            </span>
          )}
        </header>

        <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-8 sm:py-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-[2px] font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            data-testid="link-settings-home"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>

          <div className="mb-8 mt-6">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">ProMazo / Account</p>
            <h1 className="mt-1 font-display text-3xl font-bold uppercase tracking-tight sm:text-4xl">
              Settings<span className="text-brand" aria-hidden="true">.</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Manage your account and personal assistant connections to ProMazo.
            </p>
          </div>

          <section aria-labelledby="personal-settings-heading">
            <h2 id="personal-settings-heading" className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Personal access
            </h2>
            <Link
              href="/connections"
              className="group flex items-start gap-4 rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-5 text-card-foreground hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-6"
              data-testid="link-settings-connections"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-primary/30 bg-primary/10 text-brand">
                <Plug className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-bold uppercase tracking-tight">Connections</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Connect your personal AI assistant and manage its access to ProMazo.
                  Review the permissions you grant and revoke access when you no longer need it.
                </p>
                <span className="mt-3 inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.06em] text-brand">
                  Manage connections
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          </section>

          <PasswordSettings />

          {user?.role === "admin" && (
            <section aria-labelledby="administration-heading" className="mt-8">
              <h2 id="administration-heading" className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Administration
              </h2>
              <Link
                href="/admin"
                className="group flex items-start gap-4 rounded-[2px] border border-border bg-card p-5 text-card-foreground hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-6"
                data-testid="link-settings-admin"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-border bg-muted text-muted-foreground">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-lg font-bold uppercase tracking-tight">Administrative settings</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Manage organization-wide settings and administration. These controls are available only to administrators.
                  </p>
                  <span className="mt-3 inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.06em] text-brand">
                    Open administrative settings
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
