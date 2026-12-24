/**
 * Privacy.tsx — Plain-language privacy policy for the .Place community board.
 * Intentionally short and honest: this is a community tool, not a corporation.
 */

import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ArrowLeft } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { SITE_URL } from "@/lib/site";

const Privacy = () => {
  return (
    <>
      <SEOHead
        title="Privacy"
        description="How .Place handles your email, listings, and comments. A short, plain-language privacy policy for the Próspera & Roatán community board."
        canonical={`${SITE_URL}/privacy`}
      />
      <div className="min-h-screen flex flex-col bg-gradient-to-br from-red-50/30 via-orange-50/20 via-yellow-50/20 via-cyan-50/20 via-blue-50/20 to-purple-50/30">
        <Header />
        <main className="container mx-auto px-4 py-12 flex-1">
          <div className="max-w-[700px] mx-auto">
            <h1 className="text-4xl font-bold text-foreground mb-2">Privacy</h1>
            <p className="text-xl text-muted-foreground mb-12">
              Plain and short — this is a community tool, not a corporation.
            </p>

            <section className="mb-10">
              <h2 className="text-2xl font-semibold text-foreground mb-4">What we collect</h2>
              <ul className="text-muted-foreground leading-relaxed space-y-2 list-disc list-inside">
                <li>Your <strong>email address</strong>, used to log in and verify you.</li>
                <li>Any <strong>listings (notes)</strong> you submit — title, description, tags, location, contact links.</li>
                <li>Any <strong>comments</strong> you post and likes you give.</li>
              </ul>
            </section>

            <section className="mb-10">
              <h2 className="text-2xl font-semibold text-foreground mb-4">How it's used</h2>
              <p className="text-muted-foreground leading-relaxed">
                We use your email to log you in and, occasionally, to send notifications about your listings or comments. Listings and comments are displayed on the site so the community can see, contact, and interact with each other. We don't sell your data and we don't run ad networks.
              </p>
            </section>

            <section className="mb-10">
              <h2 className="text-2xl font-semibold text-foreground mb-4">Listings are public</h2>
              <p className="text-muted-foreground leading-relaxed">
                Anything you post as a listing or comment is <strong>public</strong> and visible to every visitor of the site, including search engines. Don't post anything you wouldn't want a neighbor to read. Your email address is not shown publicly — only the author name you choose.
              </p>
            </section>

            <section className="mb-10">
              <h2 className="text-2xl font-semibold text-foreground mb-4">Archiving</h2>
              <p className="text-muted-foreground leading-relaxed">
                Listings without activity for <strong>30 days</strong> are automatically archived. They stay in the database but are hidden from the main feed unless a visitor chooses to show older notes.
              </p>
            </section>

            <section className="mb-12">
              <h2 className="text-2xl font-semibold text-foreground mb-4">Questions or removal requests</h2>
              <p className="text-muted-foreground leading-relaxed">
                Email us at{" "}
                <a href="mailto:agora@thebitcoindistrict.com" className="text-primary hover:underline">
                  agora@thebitcoindistrict.com
                </a>{" "}
                if you have a privacy question or want a listing, comment, or account removed.
              </p>
            </section>

            <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline">
              <ArrowLeft className="h-4 w-4" />
              Back to marketplace
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    </>
  );
};

export default Privacy;
