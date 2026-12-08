import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Lock, RefreshCw, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

interface UnlockCardProps {
  open: boolean;
  onClose: () => void;
}

export function UnlockCard({ open, onClose }: UnlockCardProps) {
  const { captureEmail } = useAuth();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    const result = await captureEmail(email);
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setEmail("");
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-foreground/90 backdrop-blur-sm" />

      {/* Card */}
      <div
        className="relative w-full max-w-sm bg-foreground text-background border border-background/20 p-8 flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-background/60 hover:text-background transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <Lock className="h-8 w-8 opacity-60" />
        <div className="text-center">
          <p className="text-sm font-medium mb-1">Enter email to unlock all notes</p>
          <p className="text-xs opacity-60">You'll receive a verification code</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 w-full">
          <Input
            ref={inputRef}
            type="email"
            placeholder="your@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 text-sm bg-background text-foreground border-0"
            disabled={isLoading}
          />
          <Button
            type="submit"
            className="h-10 w-full bg-background text-foreground hover:bg-background/90"
            disabled={isLoading || !email.trim()}
          >
            {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : "Unlock"}
          </Button>
        </form>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    </div>
  );
}
