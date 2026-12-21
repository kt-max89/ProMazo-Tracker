import { AlertCircle, ArrowLeft } from "lucide-react";
import { ContextMascot } from "@/components/mascots/context-mascot";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-transparent p-4">
      <div className="w-full max-w-md rounded-[2px] border border-border border-t-[3px] border-t-[#eb6b7e] bg-card p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="h-4 w-4 text-[#eb6b7e] shrink-0" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#eb6b7e]">
            Error 404 / Route Not Found
          </span>
        </div>

        <div className="flex justify-center"><ContextMascot pose="confused" scale={2} animate /></div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight leading-none text-foreground">
          404 Page Not Found<span className="text-brand">.</span>
        </h1>

        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          The page you requested does not exist or may have been moved.
        </p>

        <div className="mt-6 pt-4 border-t border-border">
          <Link href="/">
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-[2px] bg-primary px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Workspace
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
