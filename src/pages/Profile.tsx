/**
 * Profile.tsx — User profile and settings page.
 *
 * Allows authenticated users to view their email and change their username.
 * Requires a fully authenticated session (not just grace period).
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { SEOHead } from "@/components/SEOHead";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, User, Mail, Shield } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { QuickPostModal } from "@/components/marketplace/QuickPostModal";
import { SITE_URL } from "@/lib/site";

const Profile = () => {
  const { user, profile, isAdmin, updateUsername, capturedEmail, session } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [quickPostOpen, setQuickPostOpen] = useState(false);

  // Sync username field when profile loads
  useEffect(() => {
    if (profile?.username) {
      setUsername(profile.username);
    }
  }, [profile?.username]);

  // Redirect if not fully authenticated (need actual session, not just grace period)
  if (!user || !session) {
    return <Navigate to="/" replace />;
  }

  const handleSave = async () => {
    if (!username.trim()) return;
    setSaving(true);
    const { error } = await updateUsername(username);
    setSaving(false);
    if (error) {
      toast({ variant: "destructive", description: error });
    } else {
      toast({ description: "Username updated!" });
    }
  };

  return (
    <>
      <SEOHead
        title="Profile"
        description="Manage your .Place account — update your username and view profile settings for the Próspera community marketplace."
        canonical={`${SITE_URL}/profile`}
        noindex
      />
      <div className="min-h-screen flex flex-col bg-background">
        <Header onQuickPost={() => setQuickPostOpen(true)} />
        <main className="container mx-auto px-4 py-12 flex-1">
          <div className="max-w-md mx-auto space-y-8">
            <div>
              <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline text-sm mb-6">
                <ArrowLeft className="h-4 w-4" />
                Back to marketplace
              </Link>
              <h1 className="text-2xl font-bold text-foreground">Profile & Settings</h1>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  Email
                </label>
                <Input value={user?.email || capturedEmail || ""} disabled className="opacity-60" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  Username
                </label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  maxLength={30}
                />
                <p className="text-xs text-muted-foreground">This name appears on your comments.</p>
              </div>

              <Button onClick={handleSave} disabled={saving || !username.trim()}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>

            {isAdmin && (
              <div className="border-t border-foreground/10 pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Shield className="h-4 w-4" />
                  <span>Admin access enabled</span>
                </div>
              </div>
            )}
          </div>
        </main>
        <Footer />
        <QuickPostModal open={quickPostOpen} onClose={() => setQuickPostOpen(false)} />
      </div>
    </>
  );
};

export default Profile;
