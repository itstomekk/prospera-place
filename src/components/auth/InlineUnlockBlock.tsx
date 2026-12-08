/**
 * InlineUnlockBlock — a highly visible, in-place sign-in block shown wherever a
 * guest tries to interact (comments, etc.).
 *
 * Two states:
 *  - no email captured yet → email form (submitting unlocks the site for 15 min
 *    and sends a magic link)
 *  - email captured, not verified → "check your inbox" with resend / change email
 */
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Lock, Mail, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export function InlineUnlockBlock({ compact = false }: { compact?: boolean }) {
  const { emailCaptured, capturedEmail, captureEmail, resendVerification } = useAuth();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const showForm = !emailCaptured || changing;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    const result = await captureEmail(email);
    setIsLoading(false);
    if (result.error) setError(result.error);
    else {
      setEmail("");
      setChanging(false);
      setCooldown(60);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setIsLoading(true);
    const result = await resendVerification();
    setIsLoading(false);
    if (result.error) setError(result.error);
    else setCooldown(60);
  };

  return (
    <div className={`border-2 border-primary/60 bg-primary/5 ${compact ? "p-3" : "p-4"} space-y-2`}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        {showForm ? <Lock className="h-4 w-4 text-primary" /> : <Mail className="h-4 w-4 text-primary" />}
        {showForm ? "Sign in to join the conversation" : "Confirm your email to comment"}
      </div>

      {showForm ? (
        <>
          <p className="text-xs text-muted-foreground">
            Enter your email — we'll send you a link. The site unlocks right away for 15 minutes,
            and clicking the link keeps you signed in.
          </p>
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9 text-sm bg-background"
              disabled={isLoading}
            />
            <Button type="submit" size="sm" className="h-9 px-4" disabled={isLoading || !email.trim()}>
              {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : "Continue"}
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            We sent a sign-in link to <span className="font-medium text-foreground">{capturedEmail}</span>.
            Click it to confirm your email and unlock commenting for good.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleResend} disabled={isLoading || cooldown > 0}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend link"}
            </Button>
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setChanging(true); setError(null); }}>
              Use another email
            </Button>
          </div>
        </>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
