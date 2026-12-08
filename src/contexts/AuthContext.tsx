import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { authApi } from "@/lib/api";

/** Signed-in user (replaces the Supabase `User`; only id and email were used). */
export interface User {
  id: string;
  email: string | null;
}

/** Marker for a server-backed session (the session itself is an HttpOnly cookie). */
export interface Session {
  user: User;
}

interface Profile {
  id: string;
  username: string | null;
  email: string | null;
}

interface AuthState {
  // Tier 1: Site unlocked (email captured)
  emailCaptured: boolean;
  capturedEmail: string | null;

  // Tier 2: Verified user (magic link/OTP confirmed)
  user: User | null;
  session: Session | null;
  isVerified: boolean;
  /** Read access to the whole site (verified session OR 15-minute email grace period). */
  hasUnlockedAccess: boolean;

  // Profile data
  profile: Profile | null;

  // Admin status
  isAdmin: boolean;

  // Superuser (no limits)
  isSuperUser: boolean;

  // Loading state
  isLoading: boolean;
}

interface AuthContextType extends AuthState {
  captureEmail: (email: string) => Promise<{ error: string | null }>;
  verifyOtp: (token: string) => Promise<{ error: string | null }>;
  resendVerification: () => Promise<{ error: string | null }>;
  /** Send a login link + code to any email without touching the captured-email state (admin page). */
  requestLogin: (email: string) => Promise<{ error: string | null }>;
  /** Sign in with an email + 6-digit code (admin page). */
  loginWithCode: (email: string, code: string) => Promise<{ error: string | null }>;
  /** Sign in as the admin account with the ADMIN_PASSWORD secret. */
  adminLogin: (password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateUsername: (username: string) => Promise<{ error: string | null }>;
  showVerificationPrompt: boolean;
  setShowVerificationPrompt: (show: boolean) => void;
}

const SUDO_KEY = "claudetomek";

const AuthContext = createContext<AuthContextType | null>(null);

const GRACE_PERIOD_MS = 15 * 60 * 1000; // 15 minutes

const STORAGE_KEYS = {
  EMAIL_CAPTURED: "agora_email_captured",
  CAPTURED_EMAIL: "agora_captured_email",
  EMAIL_CAPTURED_AT: "agora_email_captured_at",
  SUDO: "agora_sudo",
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function AuthProvider({ children }: { children: ReactNode }) {
  // Tier 1: Email capture state (stored in localStorage for site unlock)
  const [emailCaptured, setEmailCaptured] = useState(() => {
    return localStorage.getItem(STORAGE_KEYS.EMAIL_CAPTURED) === "true";
  });
  const [capturedEmail, setCapturedEmail] = useState<string | null>(() => {
    return localStorage.getItem(STORAGE_KEYS.CAPTURED_EMAIL);
  });

  // Tier 2: server session state
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperUser, setIsSuperUser] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // UI state for showing verification prompt
  const [showVerificationPrompt, setShowVerificationPrompt] = useState(false);

  // Grace period state
  const [inGracePeriod, setInGracePeriod] = useState(() => {
    const capturedAt = localStorage.getItem(STORAGE_KEYS.EMAIL_CAPTURED_AT);
    if (!capturedAt) return false;
    return Date.now() - parseInt(capturedAt, 10) < GRACE_PERIOD_MS;
  });

  /**
   * isVerified = a real, server-backed session. Only a session lets the user
   * write to the database (comments, likes, posts), so every interaction gate
   * must use this — never the grace period.
   */
  const isVerified = !!session && !!user;

  /**
   * hasUnlockedAccess = allowed to *read* the full site. True during the 15 min
   * grace period that starts when an email is submitted, and permanently once
   * the emailed link is clicked.
   */
  const hasUnlockedAccess = isVerified || inGracePeriod;

  // Timer to expire grace period
  useEffect(() => {
    if (!inGracePeriod || (session && user)) return;
    const capturedAt = localStorage.getItem(STORAGE_KEYS.EMAIL_CAPTURED_AT);
    if (!capturedAt) { setInGracePeriod(false); return; }
    const remaining = GRACE_PERIOD_MS - (Date.now() - parseInt(capturedAt, 10));
    if (remaining <= 0) { setInGracePeriod(false); return; }
    const timer = setTimeout(() => setInGracePeriod(false), remaining);
    return () => clearTimeout(timer);
  }, [inGracePeriod, session, user]);

  /** Load the session from the server cookie (GET /api/auth/me). */
  const refresh = useCallback(async () => {
    try {
      const me = await authApi.me();
      if (me.user) {
        setUser(me.user);
        setSession({ user: me.user });
        setProfile(me.profile);
        setIsAdmin(me.isAdmin);
        if (me.user.email) {
          localStorage.setItem(STORAGE_KEYS.EMAIL_CAPTURED, "true");
          localStorage.setItem(STORAGE_KEYS.CAPTURED_EMAIL, me.user.email);
          setEmailCaptured(true);
          setCapturedEmail(me.user.email);
        }
      } else {
        setUser(null);
        setSession(null);
        setProfile(null);
        setIsAdmin(false);
      }
    } catch {
      // API unreachable: stay signed out, the site still reads public data
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initialize auth state
  useEffect(() => {
    // Sudo is session-scoped: activated by ?sudo=KEY in the URL, persisted only
    // for the current tab via sessionStorage. Closing the tab drops sudo so
    // regular admins don't accidentally stack likes from a normal session.
    // The server only lets admins stack likes.
    const params = new URLSearchParams(window.location.search);
    const sudoParam = params.get("sudo");
    if (sudoParam === SUDO_KEY) {
      sessionStorage.setItem(STORAGE_KEYS.SUDO, SUDO_KEY);
    }
    // Clean up legacy localStorage sudo flag from older versions
    localStorage.removeItem(STORAGE_KEYS.SUDO);
    const hasSudo = sessionStorage.getItem(STORAGE_KEYS.SUDO) === SUDO_KEY;
    setIsSuperUser(hasSudo);

    refresh();
  }, [refresh]);

  const startGracePeriod = (email: string) => {
    const now = Date.now().toString();
    localStorage.setItem(STORAGE_KEYS.EMAIL_CAPTURED, "true");
    localStorage.setItem(STORAGE_KEYS.CAPTURED_EMAIL, email);
    localStorage.setItem(STORAGE_KEYS.EMAIL_CAPTURED_AT, now);
    setEmailCaptured(true);
    setCapturedEmail(email);
    setInGracePeriod(true);
  };

  // Capture email and send magic link + code
  const captureEmail = useCallback(async (email: string): Promise<{ error: string | null }> => {
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return { error: "Please enter a valid email address" };
    }

    try {
      const result = await authApi.request(trimmedEmail);
      if (!result.emailSent) return { error: "Email sign-in is temporarily unavailable. Please try again later." };
    } catch (e) {
      return { error: errMsg(e) };
    }

    // Mark email as captured (unlocks site) + start grace period
    startGracePeriod(trimmedEmail);
    return { error: null };
  }, []);

  const loginWithCode = useCallback(async (email: string, code: string): Promise<{ error: string | null }> => {
    try {
      await authApi.verify(email.trim().toLowerCase(), code.trim());
      await refresh();
      return { error: null };
    } catch (e) {
      return { error: errMsg(e) };
    }
  }, [refresh]);

  // Verify OTP code
  const verifyOtp = useCallback(async (token: string): Promise<{ error: string | null }> => {
    if (!capturedEmail) {
      return { error: "No email to verify" };
    }
    return loginWithCode(capturedEmail, token);
  }, [capturedEmail, loginWithCode]);

  // Resend verification
  const resendVerification = useCallback(async (): Promise<{ error: string | null }> => {
    if (!capturedEmail) {
      return { error: "No email to verify" };
    }
    try {
      const result = await authApi.request(capturedEmail);
      if (!result.emailSent) return { error: "Email sign-in is temporarily unavailable. Please try again later." };
      return { error: null };
    } catch (e) {
      return { error: errMsg(e) };
    }
  }, [capturedEmail]);

  const requestLogin = useCallback(async (email: string): Promise<{ error: string | null }> => {
    try {
      const result = await authApi.request(email.trim().toLowerCase());
      if (!result.emailSent) return { error: "Email sign-in is temporarily unavailable. Please try again later." };
      return { error: null };
    } catch (e) {
      return { error: errMsg(e) };
    }
  }, []);

  const adminLogin = useCallback(async (password: string): Promise<{ error: string | null }> => {
    try {
      await authApi.adminLogin(password);
      await refresh();
      return { error: null };
    } catch (e) {
      return { error: errMsg(e) };
    }
  }, [refresh]);

  // Sign out
  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore network errors */
    }
    sessionStorage.removeItem(STORAGE_KEYS.SUDO);
    // Keep email captured state (site remains unlocked)
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsAdmin(false);
    setIsSuperUser(false);
  }, []);

  // Update username
  const updateUsername = useCallback(async (username: string): Promise<{ error: string | null }> => {
    if (!user) {
      return { error: "Not logged in" };
    }
    try {
      const res = await authApi.updateUsername(username.trim());
      setProfile((prev) => prev ? { ...prev, username: res.username } : null);
      return { error: null };
    } catch (e) {
      return { error: errMsg(e) };
    }
  }, [user]);

  const value: AuthContextType = {
    emailCaptured,
    capturedEmail,
    user,
    session,
    isVerified,
    hasUnlockedAccess,
    profile,
    isAdmin,
    isSuperUser,
    isLoading,
    captureEmail,
    verifyOtp,
    resendVerification,
    requestLogin,
    loginWithCode,
    adminLogin,
    signOut,
    updateUsername,
    showVerificationPrompt,
    setShowVerificationPrompt,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
