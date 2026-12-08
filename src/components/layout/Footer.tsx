/**
 * Footer.tsx — Site footer with credit, navigation links, and auth actions.
 */

import { Link, useSearchParams } from "react-router-dom";
import { ListingCategory } from "@/types/listing";
import { useAuth } from "@/contexts/AuthContext";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { LogOut, Download, User } from "lucide-react";

export function Footer() {
  const [searchParams] = useSearchParams();
  const { isVerified, signOut, capturedEmail } = useAuth();
  const { canInstall, promptInstall } = usePWAInstall();

  const linkClass = "text-muted-foreground hover:text-foreground hover:underline transition-colors font-medium";

  return (
    <footer className="mt-auto py-6">
      <div className="container mx-auto px-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground text-center sm:text-left flex items-center gap-0 flex-wrap justify-center">
            <span className="whitespace-nowrap">
              Built by{" "}
              <a
                href="https://thebitcoindistrict.com"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Bitcoin District Próspera
              </a>
            </span>
            <span className="mx-2 text-muted-foreground/50">•</span>
            <Link to="/about" className={linkClass}>
              About
            </Link>
            <span className="mx-2 text-muted-foreground/50">•</span>
            <Link to="/privacy" className={linkClass}>
              Privacy
            </Link>
            {isVerified && (
              <>
                <span className="mx-2 text-muted-foreground/50">•</span>
                <Link to="/profile" className={`${linkClass} inline-flex items-center gap-1`}>
                  <User className="h-3 w-3" />
                  Profile
                </Link>
              </>
            )}
            {canInstall && (
              <>
                <span className="mx-2 text-muted-foreground/50">•</span>
                <button onClick={promptInstall} className={`${linkClass} inline-flex items-center gap-1`}>
                  <Download className="h-3 w-3" />
                  Install App
                </button>
              </>
            )}
            {(isVerified || capturedEmail) && (
              <>
                <span className="mx-2 text-muted-foreground/50">•</span>
                <button onClick={signOut} className={`${linkClass} inline-flex items-center gap-1`}>
                  <LogOut className="h-3 w-3" />
                  Log out
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </footer>
  );
}
