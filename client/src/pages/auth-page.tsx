import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useLocation, Redirect } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Zap, Lock, Mail, User, ListTodo, FileSearch, MessageSquare, PlusCircle } from "lucide-react";

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [registrationCode, setRegistrationCode] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, register, user } = useAuth();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password, displayName, registrationCode);
      }
      if (location === "/auth") setLocation("/", { replace: true });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message || "Something went wrong",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  if (user) return <Redirect to="/" replace />;

  return (
    <div className="min-h-screen flex bg-transparent" data-testid="auth-page">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md rounded-[2px] border border-border border-t-[3px] border-t-brand bg-card p-6 sm:p-8">
          <div className="mb-7">
            <div className="flex items-center gap-2 mb-3">
              <div className="inline-flex items-center justify-center w-8 h-8 rounded-[2px] border border-primary/30 bg-primary/10">
                <Zap className="w-4 h-4 text-brand" />
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
                ProMazo / Internal Workspace
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight leading-none" data-testid="text-auth-title">
              {isLogin ? "Welcome back" : "Create account"}<span className="text-brand">.</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-2">
              {isLogin ? "Sign in to access your notes and team workspace." : "Get started with ProMazo Task Tracker."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground mb-1.5 block">Display Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    data-testid="input-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-[2px] border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder="Your name"
                    required
                  />
                </div>
              </div>
            )}
            {!isLogin && (
              <div>
                <label htmlFor="registration-code" className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground mb-1.5 block">Registration code</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    data-testid="input-registration-code"
                    id="registration-code"
                    type="password"
                    autoComplete="off"
                    value={registrationCode}
                    onChange={(e) => setRegistrationCode(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-[2px] border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder="Enter your registration code"
                    aria-label="Registration code"
                    required
                  />
                </div>
              </div>
            )}
            <div>
              <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  data-testid="input-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[2px] border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder="you@company.com"
                  required
                />
              </div>
            </div>
            <div>
              <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground mb-1.5 block">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  data-testid="input-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[2px] border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder={isLogin ? "Your password" : "Min 8 characters"}
                  required
                  minLength={isLogin ? 1 : 8}
                />
              </div>
            </div>
            <button
              data-testid="button-submit-auth"
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-[2px] bg-primary text-primary-foreground font-mono text-xs font-bold uppercase tracking-[0.08em] hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              data-testid="button-toggle-auth-mode"
              onClick={() => setIsLogin(!isLogin)}
              className="font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground hover:text-foreground transition-colors"
            >
              {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>

          <div className="mt-6 p-3 rounded-[2px] border border-border bg-muted/40 text-xs text-muted-foreground">
            <Zap className="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5 text-brand" />
            Your data is not used for model training. Queries are processed securely and not stored externally.
          </div>
        </div>
      </div>

      <div className="hidden lg:flex flex-1 border-l border-border bg-card/90 items-center justify-center p-10">
        <div className="max-w-md">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand mb-2">
            National Team Platform
          </p>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-[2px] bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <h2 className="font-display text-3xl font-bold uppercase tracking-tight leading-none">
              ProMazo Task Tracker<span className="text-brand">.</span>
            </h2>
          </div>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Your AI-powered assistant for the ProMazo national team. Knows your documents, tracks your tasks, and helps the team move faster.
          </p>
          <ul className="mt-8 space-y-3">
            <li className="flex items-start gap-3.5 rounded-[2px] border border-border bg-background/80 p-3.5">
              <div className="w-8 h-8 rounded-[2px] border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <FileSearch className="w-4 h-4 text-brand" />
              </div>
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">Search your documents</p>
                <p className="text-muted-foreground text-xs mt-1 leading-relaxed">Ask anything about your internal docs and get answers with cited sources.</p>
              </div>
            </li>
            <li className="flex items-start gap-3.5 rounded-[2px] border border-border bg-background/80 p-3.5">
              <div className="w-8 h-8 rounded-[2px] border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <ListTodo className="w-4 h-4 text-brand" />
              </div>
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">Track team tasks</p>
                <p className="text-muted-foreground text-xs mt-1 leading-relaxed">Ask what's in progress, blocked, or done — queries the live task board.</p>
              </div>
            </li>
            <li className="flex items-start gap-3.5 rounded-[2px] border border-border bg-background/80 p-3.5">
              <div className="w-8 h-8 rounded-[2px] border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <PlusCircle className="w-4 h-4 text-brand" />
              </div>
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">Propose new tasks</p>
                <p className="text-muted-foreground text-xs mt-1 leading-relaxed">Surface action items from your conversations for one-click creation.</p>
              </div>
            </li>
            <li className="flex items-start gap-3.5 rounded-[2px] border border-border bg-background/80 p-3.5">
              <div className="w-8 h-8 rounded-[2px] border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <MessageSquare className="w-4 h-4 text-brand" />
              </div>
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">Always in context</p>
                <p className="text-muted-foreground text-xs mt-1 leading-relaxed">Full chat history kept per session so the assistant always knows the thread.</p>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
