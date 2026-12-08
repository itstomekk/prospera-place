import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { SEOHead } from "@/components/SEOHead";

const concepts = [
  { slug: "noir-board", number: "01", title: "Neighborhood Board", description: "The most tactile version: colorful category signals, compact notices, and a dedicated reading panel." },
  { slug: "noir-paper", number: "02", title: "Island Paper", description: "The strongest editorial hierarchy: listings read like a local newspaper rather than application cards." },
  { slug: "noir-directory", number: "03", title: "Community Index", description: "The calmest and most systematic version: structured metadata, clear sections, and easier scanning." },
  { slug: "glasshouse-landing", number: "04", title: "Glasshouse Landing", description: "A bright, welcoming first visit with live community proof and a highly visible email entrance." },
  { slug: "glasshouse-browse", number: "05", title: "Glasshouse Browse", description: "The same daylight palette as a spacious working view, with search, rainbow filters, and separated reading." },
];

export default function DesignGallery() {
  return (
    <div className="noir-shell noir-gallery">
      <SEOHead title="Design studies" description="Bright and Editorial Noir design studies for the .Place community marketplace." />
      <header className="noir-gallery-header">
        <div className="noir-brand group"><Logo className="h-16" /><div><span>.Place</span><small>Design studies</small></div></div>
        <Link to="/" className="noir-back">Current site <ArrowUpRight /></Link>
      </header>
      <main className="noir-gallery-main">
        <span className="noir-eyebrow">Bright + Editorial Noir · comparison set</span>
        <h1>Five ways to give<br />community notes room.</h1>
        <p>Each version uses current listings and the real email access flow. The two new Glasshouse studies test a brighter welcome and a roomier browsing experience without replacing the original concepts.</p>
        <div className="noir-gallery-grid">
          {concepts.map((concept) => (
            <Link key={concept.slug} to={`/design/${concept.slug}`} className="noir-concept-card">
              <span>{concept.number}</span>
              <div><h2>{concept.title}</h2><p>{concept.description}</p></div>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}