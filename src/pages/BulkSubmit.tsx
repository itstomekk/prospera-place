import { useState } from "react";
import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SEOHead } from "@/components/SEOHead";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Loader2, Check, AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface ParsedListing {
  name: string;
  category: string;
  short_description: string;
  [key: string]: any;
}

export default function BulkSubmit() {
  const { user, session, isAdmin, isLoading } = useAuth();
  const [rawText, setRawText] = useState("");
  const [parsed, setParsed] = useState<ParsedListing[]>([]);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const hasAdminAccess = !!user && !!session && isAdmin;

  // The admin session is an HttpOnly cookie; the server checks the admin role on every call.
  const ensureAdmin = () => {
    if (!hasAdminAccess) throw new Error("Please sign in as an admin first.");
  };

  const handleParse = async () => {
    if (!rawText.trim()) return;
    setParsing(true);
    setParsed([]);
    setSubmitted(false);

    try {
      ensureAdmin();
      const data = await api.post<any>("/api/admin/parse-listings", { rawText });
      if (!data?.listings?.length) {
        toast.error("No notes could be parsed from the text.");
        return;
      }

      setParsed(data.listings);
      const msgs = [`Parsed ${data.listings.length} new listing(s)`];
      if (data.expiredCount > 0) msgs.push(`${data.expiredCount} expired filtered`);
      if (data.duplicateCount > 0) msgs.push(`${data.duplicateCount} duplicate(s) found`);
      if (data.mergedCount > 0) msgs.push(`${data.mergedCount} merged with new info`);
      toast.success(msgs.join(" · "));
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to parse: " + (err.message || "Unknown error"));
    } finally {
      setParsing(false);
    }
  };

  const removeListing = (index: number) => {
    setParsed((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!parsed.length) return;
    setSubmitting(true);

    try {
      ensureAdmin();
      const data = await api.post<any>("/api/admin/save-listings", { listings: parsed });

      if (data?.error) throw new Error(data.error);

      const msgs: string[] = [];
      if (data.insertedCount > 0) msgs.push(`${data.insertedCount} note(s) saved`);
      if (data.duplicateCount > 0) msgs.push(`${data.duplicateCount} duplicate(s) skipped`);
      toast.success(msgs.join(", ") || "Done!");

      setSubmitted(true);
      setParsed([]);
      setRawText("");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to save: " + (err.message || "Unknown error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SEOHead title="Bulk Submit" description="Admin tool to bulk-import notes into the .Place community marketplace by pasting raw text for AI-assisted parsing and review." noindex />
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8 flex-1 max-w-3xl">
          <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>

          {isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking admin access...
            </div>
          ) : !hasAdminAccess ? (
            <div className="rounded-md border border-border bg-card p-6">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 text-muted-foreground" />
                <div className="space-y-2">
                  <h1 className="text-2xl font-bold">Bulk Submit</h1>
                  <p className="text-sm text-muted-foreground">
                    This tool is admin-only. Sign in through the admin page first so uploads use your secure account session instead of the public site token.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button asChild>
                  <Link to="/admin">Go to Admin Login</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/">Back Home</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold mb-1">Bulk Submit</h1>
              <p className="text-muted-foreground mb-2 text-sm">
                Paste raw note text below. AI will parse it into structured notes for review before saving.
              </p>
              <p className="text-xs text-muted-foreground mb-6">Signed in as {user.email}</p>

              <Textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Paste notes here, e.g.:\n\nYoga at Dharma\ncategory: events\nshort_description: Saturday yoga...\nlocation: Dharma, Roatán\n...`}
                className="min-h-[240px] font-mono text-xs mb-4"
              />

              <Button onClick={handleParse} disabled={parsing || !rawText.trim()} className="mb-8">
                {parsing ? <><Loader2 className="h-4 w-4 animate-spin mr-1" /> Parsing...</> : "Parse with AI"}
              </Button>

              {parsed.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">
                    {parsed.length} note(s) parsed — review before saving
                  </h2>

                  {parsed.map((listing, i) => (
                    <div key={i} className="border border-border rounded-md p-4 bg-card relative">
                      <button
                        onClick={() => removeListing(i)}
                        className="absolute top-3 right-3 text-muted-foreground hover:text-destructive"
                        title="Remove"
                        aria-label="Remove listing"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <p className="font-semibold">{listing.name}</p>
                      <p className="text-xs text-muted-foreground mb-2">
                        {listing.category} {listing.location && `· ${listing.location}`}
                      </p>
                      <p className="text-sm">{listing.short_description}</p>
                      <details className="mt-2">
                        <summary className="text-xs text-muted-foreground cursor-pointer">All fields</summary>
                        <pre className="text-xs mt-1 overflow-x-auto whitespace-pre-wrap text-muted-foreground">
                          {JSON.stringify(listing, null, 2)}
                        </pre>
                      </details>
                    </div>
                  ))}

                  <Button onClick={handleSubmit} disabled={submitting} className="mt-4">
                    {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-1" /> Saving...</> : `Save ${parsed.length} note(s)`}
                  </Button>
                </div>
              )}

              {submitted && (
                <div className="flex items-center gap-2 text-primary mt-4">
                  <Check className="h-5 w-5" /> Notes saved successfully.
                </div>
              )}
            </>
          )}
        </main>
        <Footer />
      </div>
    </>
  );
}
