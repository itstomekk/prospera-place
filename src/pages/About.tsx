import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ArrowLeft } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { SITE_URL } from "@/lib/site";

const About = () => {
  return (
    <>
      <SEOHead 
        title="About"
        description=".Place is a community marketplace for Próspera and Roatán — buy, sell, hire, attend events, and connect with neighbors."
        canonical={`${SITE_URL}/about`}
      />
      <div className="min-h-screen flex flex-col bg-gradient-to-br from-red-50/30 via-orange-50/20 via-yellow-50/20 via-cyan-50/20 via-blue-50/20 to-purple-50/30">
        <Header />
        <main className="container mx-auto px-4 py-12 flex-1">
        <div className="max-w-[700px] mx-auto">
          <h1 className="text-4xl font-bold text-foreground mb-2">
            About .Place Community Board
          </h1>
          <p className="text-xl text-muted-foreground mb-12">
            The community board for Próspera &amp; Roatán.
          </p>

          <section className="mb-10">
            <h2 className="text-2xl font-semibold text-foreground mb-4">
              What you'll find here
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              .Place is a simple, open directory where locals and visitors share notes about what they offer, need, or want to share. Think of it as a community bulletin board — digital but personal.
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-2 list-disc list-inside">
              <li><strong>Buy &amp; Sell</strong> — goods, equipment, food, handmade items</li>
              <li><strong>Services</strong> — freelancers, guides, tutors, contractors</li>
              <li><strong>Jobs</strong> — local hiring and freelance gigs</li>
              <li><strong>Events</strong> — meetups, workshops, community gatherings</li>
              <li><strong>Announcements</strong> — news, updates, lost &amp; found</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-semibold text-foreground mb-4">
              Bitcoin-friendly
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Many notes accept Bitcoin. Every note shows whether BTC is accepted so you can choose where to spend and who to support. The goal is to make it easy for people and businesses here to operate on a Bitcoin standard — but it's not required.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-semibold text-foreground mb-4">
              How it works
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Enter your email to unlock the full directory. Anyone can submit a note — each entry is reviewed before it goes live. You can like notes, leave comments, and connect directly with sellers and service providers. Notes without activity for 30 days are automatically archived.
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-semibold text-foreground mb-4">
              Not a corporation
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              This is not an exchange, not a rating site, and not an official platform. It's a community tool, built for the people who live and work here.
            </p>
          </section>

          <p className="text-sm text-muted-foreground mb-8 italic">
            Notes are user-submitted. Please do your own diligence. Nothing here is legal, tax, or financial advice.
          </p>

          <p className="text-sm text-muted-foreground mb-8">
            Contact: <a href="mailto:agora@thebitcoindistrict.com" className="text-primary hover:underline">agora@thebitcoindistrict.com</a>
          </p>

          <Link 
            to="/" 
            className="inline-flex items-center gap-2 text-primary hover:underline"
          >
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

export default About;
