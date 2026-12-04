import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type AuthMode = "sign-in" | "sign-up" | "forgot-password" | "update-password";

export function isSupabasePasswordRecovery(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
}

export function AdminSignIn({ path, onSignedIn }: { path: string; onSignedIn: () => void | Promise<void> }) {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isSupabasePasswordRecovery()) setMode("update-password");
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("update-password");
    });
    return () => subscription.unsubscribe();
  }, []);

  const selectMode = (nextMode: AuthMode) => {
    setError("");
    setMessage("");
    setMode(nextMode);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const cleanEmail = email.trim();
      const redirectTo = `${window.location.origin}${path}`;

      if (mode === "sign-in") {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (authError) throw authError;
        if (data.session) await onSignedIn();
        else setMessage("Email confirmation is required before signing in.");
      } else if (mode === "sign-up") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (authError) throw authError;
        if (data.session) await onSignedIn();
        else setMessage("Check your email to confirm your new account.");
      } else if (mode === "forgot-password") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
        if (authError) throw authError;
        setMessage("If the account exists, a password reset email is on its way.");
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password: newPassword });
        if (authError) throw authError;
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
        setPassword("");
        setNewPassword("");
        setMessage("Password updated.");
        await onSignedIn();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "sign-in" ? "Account sign in"
    : mode === "sign-up" ? "Create account"
      : mode === "forgot-password" ? "Reset password" : "Set a new password";

  return (
    <div className="mx-auto mt-10 max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
      <h1 className="font-display text-2xl">{title}</h1>
      {mode === "sign-in" && <p className="text-sm text-muted-foreground">Sign in with your Supabase account.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      <form className="space-y-3" onSubmit={submit}>
        {mode !== "update-password" && (
          <label className="block space-y-1.5 text-sm font-medium">
            Email
            <Input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
        )}
        {(mode === "sign-in" || mode === "sign-up") && (
          <label className="block space-y-1.5 text-sm font-medium">
            Password
            <Input type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
        )}
        {mode === "update-password" && (
          <label className="block space-y-1.5 text-sm font-medium">
            New password
            <Input type="password" autoComplete="new-password" minLength={6} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          </label>
        )}
        <Button className="w-full" type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : mode === "forgot-password" ? "Send reset email" : "Update password"}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {mode === "sign-in" && <>
          <Button type="button" variant="ghost" size="sm" onClick={() => selectMode("sign-up")}>Create account</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => selectMode("forgot-password")}>Forgot password?</Button>
        </>}
        {mode !== "sign-in" && mode !== "update-password" && <Button type="button" variant="ghost" size="sm" onClick={() => selectMode("sign-in")}>Back to sign in</Button>}
      </div>
    </div>
  );
}

export function AccountControls({ email, path, onSignedOut }: { email?: string | null | undefined; path: string; onSignedOut: () => void }) {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const sendPasswordReset = async () => {
    if (!email) return;
    setError("");
    setMessage("");
    const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${path}`,
    });
    if (authError) setError(authError.message);
    else setMessage("Password reset email sent.");
  };

  const signOut = async () => {
    setError("");
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    else onSignedOut();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {email && <span className="hidden text-sm text-muted-foreground sm:inline">{email}</span>}
      {email && <Button variant="ghost" size="sm" onClick={sendPasswordReset}>Reset password</Button>}
      <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
      {message && <span role="status" className="text-sm text-muted-foreground">{message}</span>}
      {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
    </div>
  );
}
