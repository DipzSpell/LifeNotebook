import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import Logo from "../Logo";
import { scrollToSection } from "../../lib/scrollToSection";

const LINKS = [
  { id: "features", label: "Features" },
  { id: "flow", label: "Integrations" },
  { id: "pricing", label: "Pricing" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <header
      className="sticky top-0 z-40"
      style={{ background: "var(--bg-base)", borderBottom: "1px solid var(--border-subtle)" }}
    >
      <nav className="max-w-6xl mx-auto flex items-center justify-between px-4 sm:px-6 h-16">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo size={30} className="rounded-lg" />
          <span className="font-display font-extrabold text-base" style={{ color: "var(--text-primary)" }}>LifeNotebook</span>
        </Link>

        <div className="hidden md:flex items-center gap-7 [&>a]:py-3">
          {LINKS.map((l) => (
            <a key={l.id} href={`#${l.id}`} onClick={scrollToSection(l.id)} className="text-base font-medium transition-colors hover:opacity-80" style={{ color: "var(--text-secondary)" }}>
              {l.label}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Link to="/login" className="text-base font-medium" style={{ color: "var(--text-secondary)" }}>Sign in</Link>
          <Link to="/login" className="glass-btn glass-btn-accent" style={{ padding: "0.55rem 1.1rem", fontSize: 15, fontWeight: 700 }}>
            Get started
          </Link>
        </div>

        <button className="md:hidden w-11 h-11 flex items-center justify-center" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
          {open ? <X size={22} style={{ color: "var(--text-primary)" }} /> : <Menu size={22} style={{ color: "var(--text-primary)" }} />}
        </button>
      </nav>

      {open && (
        <div className="md:hidden px-4 pb-4 pt-2 flex flex-col" style={{ borderTop: "1px solid var(--border-subtle)" }}>
          {LINKS.map((l) => (
            <a key={l.id} href={`#${l.id}`} onClick={(e) => { setOpen(false); scrollToSection(l.id)(e); }} className="text-base font-medium min-h-[44px] flex items-center" style={{ color: "var(--text-secondary)" }}>
              {l.label}
            </a>
          ))}
          <Link to="/login" className="text-base font-medium min-h-[44px] flex items-center" style={{ color: "var(--text-secondary)" }}>Sign in</Link>
          <Link to="/login" className="glass-btn glass-btn-accent text-center mt-1" style={{ padding: "0.6rem 1.1rem", fontSize: 15, fontWeight: 700 }}>
            Get started
          </Link>
        </div>
      )}
    </header>
  );
}
