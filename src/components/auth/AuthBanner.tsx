import { useState, useRef, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { Lock, Mail, RefreshCw, X } from "lucide-react";

type VerifyView = "code" | "new-email";

type BannerMode = "capture" | "verify" | "action-blocked";

interface AuthBannerProps {
  mode?: BannerMode;
  onClose?: () => void;
}

export function AuthBanner({ mode: forcedMode, onClose }: AuthBannerProps) {
  const {
    emailCaptured,
    capturedEmail,
    isVerified,
    captureEmail,
    verifyOtp,
    resendVerification,
    showVerificationPrompt,
    setShowVerificationPrompt,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyView, setVerifyView] = useState<VerifyView>("code");
  const [newEmail, setNewEmail] = useState("");
  const [attention, setAttention] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  // Determine which mode to show
  const getMode = (): BannerMode | null => {
    if (forcedMode) return forcedMode;
    // Guests (no email yet) get the persistent bottom capture bar
    if (!emailCaptured) return "capture";
    if (showVerificationPrompt && !isVerified) return "action-blocked";
    if (emailCaptured && !isVerified) return "verify";
    return null;
  };


  const mode = getMode();

  // Surface Supabase auth errors returned in the URL hash (e.g. an expired or
  // already-used magic link) so the user knows why they are still signed out.
  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const code = params.get("error_code");
    if (!code) return;
    setError(
      code === "otp_expired"
        ? "That sign-in link expired. Tap Resend to get a fresh one."
        : params.get("error_description")?.replace(/\+/g, " ") || "Sign-in failed. Please try again."
    );
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  // Handle resend cooldown
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Focus email input when banner shows
  useEffect(() => {
    if (mode === "capture" && emailInputRef.current) {
      emailInputRef.current.focus();
    }
  }, [mode]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const result = await captureEmail(email);
    
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setEmail("");
      setResendCooldown(60);
    }
  };

  const handleOtpSubmit = async () => {
    if (otp.length !== 6) return;
    
    setError(null);
    setIsLoading(true);

    const result = await verifyOtp(otp);
    
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
      setOtp("");
    } else {
      setShowVerificationPrompt(false);
      onClose?.();
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    
    setError(null);
    setIsLoading(true);

    const result = await resendVerification();
    
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setResendCooldown(60);
    }
  };

  const handleNewEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const result = await captureEmail(newEmail);
    
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setNewEmail("");
      setVerifyView("code");
      setResendCooldown(60);
    }
  };

  const handleClose = () => {
    setShowVerificationPrompt(false);
    onClose?.();
  };

  // Trigger attention animation externally
  const triggerAttention = useCallback(() => {
    setAttention(true);
    setTimeout(() => setAttention(false), 800);
    if (mode === "capture" && emailInputRef.current) {
      emailInputRef.current.focus();
    }
  }, [mode]);

  // Expose triggerAttention globally
  useEffect(() => {
    (window as any).__authBannerAttention = triggerAttention;
    return () => { delete (window as any).__authBannerAttention; };
  }, [triggerAttention]);

  // Auto-pulse when verification prompt appears
  useEffect(() => {
    if (showVerificationPrompt && !isVerified) {
      triggerAttention();
    }
  }, [showVerificationPrompt, isVerified, triggerAttention]);

  // Don't render if fully verified and no forced mode
  if (!mode) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[60]"
      style={{
        animation: attention
          ? 'authBannerPulse 0.6s cubic-bezier(0.22, 1, 0.36, 1)'
          : 'authBannerSlideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) both',
      }}
    >
      <style>{`
        @keyframes authBannerSlideUp {
          from { transform: translateY(100%); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes authBannerPulse {
          0% { transform: translateY(0) scale(1); }
          15% { transform: translateY(-12px) scale(1.03); }
          30% { transform: translateY(-6px) scale(1.01); box-shadow: 0 -4px 20px rgba(0,0,0,0.3); }
          50% { transform: translateY(-10px) scale(1.02); }
          70% { transform: translateY(-3px) scale(1); }
          100% { transform: translateY(0) scale(1); }
        }
      `}</style>
      <div className="bg-foreground text-background px-4 py-2 w-full shadow-[0_-2px_10px_rgba(0,0,0,0.15)]">
        {mode === "capture" && (
          <form onSubmit={handleEmailSubmit} className="flex items-center gap-3 justify-center max-w-screen-lg mx-auto">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Lock className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Enter your email to unlock all notes</span>
            </div>

            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <Input
                ref={emailInputRef}
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-7 text-xs bg-background text-foreground border-0"
                disabled={isLoading}
              />
              <Button type="submit" size="sm" className="h-7 text-xs px-3" disabled={isLoading || !email.trim()}>
                {isLoading ? <RefreshCw className="h-3 w-3 animate-spin" /> : "Unlock"}
              </Button>
            </div>
            {error && <p className="text-xs text-destructive font-medium">{error}</p>}
          </form>
        )}

        {(mode === "verify" || mode === "action-blocked") && verifyView === "code" && (
          <div className="flex items-center gap-3 justify-center max-w-screen-lg mx-auto flex-wrap">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Mail className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">
                Email is on the way — check your inbox and click the link to finish signing in.
              </span>
              <span className="sm:hidden">Email sent — check your inbox</span>
            </div>
            
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResend}
                disabled={isLoading || resendCooldown > 0}
                className="h-7 text-xs px-2 text-background/70 hover:text-background hover:bg-background/10"
              >
                {resendCooldown > 0 ? `${resendCooldown}s` : "Resend"}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setVerifyView("new-email"); setError(null); }}
                className="h-7 text-xs px-2 text-background/70 hover:text-background hover:bg-background/10"
              >
                Try again
              </Button>

              {mode === "action-blocked" && (
                <Button variant="ghost" size="icon" onClick={handleClose} className="h-7 w-7 text-background/70 hover:text-background hover:bg-background/10">
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>

            {capturedEmail && (
              <span className="hidden md:inline text-xs text-background/60">
                Sent to {capturedEmail}
              </span>
            )}
            {error && <p className="text-xs text-destructive font-medium">{error}</p>}
          </div>
        )}

        {(mode === "verify" || mode === "action-blocked") && verifyView === "new-email" && (
          <form onSubmit={handleNewEmailSubmit} className="flex items-center gap-3 justify-center max-w-screen-lg mx-auto">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Mail className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Enter new email</span>
            </div>
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <Input
                type="email"
                placeholder="your@email.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="h-7 text-xs bg-background text-foreground border-0"
                disabled={isLoading}
                autoFocus
              />
              <Button type="submit" size="sm" className="h-7 text-xs px-3" disabled={isLoading || !newEmail.trim()}>
                {isLoading ? <RefreshCw className="h-3 w-3 animate-spin" /> : "Send"}
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => { setVerifyView("code"); setError(null); }}
              className="h-7 text-xs px-2 text-background/70 hover:text-background hover:bg-background/10"
            >
              Back
            </Button>
            {error && <p className="text-xs text-destructive font-medium">{error}</p>}
          </form>
        )}
      </div>
    </div>
  );
}

// Export a focus function for external use
export function focusAuthBanner() {
  (window as any).__authBannerAttention?.();
}
