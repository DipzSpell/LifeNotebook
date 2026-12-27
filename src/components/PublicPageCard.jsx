/** Layout of the pages you can read without an account: about, terms, privacy. */
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Logo from "./Logo";

export default function PublicPageCard({ icon, title, subtitle, children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Opened from another page: go back to it. Opened by its own link: go to the start
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(user ? "/dashboard" : "/login"));
  return (
    <main className="min-h-dvh px-4 pb-8" style={{ background: "var(--bg-base)", color: "var(--text-primary)", paddingTop: "calc(1rem + env(safe-area-inset-top))" }}>
      <div className="max-w-2xl mx-auto">
        <button type="button" onClick={goBack} className="inline-flex items-center gap-2 min-h-[44px] mb-2 text-sm font-semibold" style={{ color: "var(--accent)" }}>
          <ArrowLeft size={18} /> Back
        </button>
        <div className="glass-card p-5 sm:p-8">
          <div className="flex items-center gap-4 mb-6">
            {icon
              ? <span aria-hidden="true" className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0" style={{ background: "var(--tint-mood)" }}>{icon}</span>
              : <Logo size={48} className="rounded-2xl" />}
            <div>
              <h1 className="page-title">{title}</h1>
              {subtitle && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>}
            </div>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}

/** A titled paragraph of the terms and privacy pages. */
export function TextSection({ title, children }) {
  return (
    <section className="mb-6 last:mb-0">
      <h2 className="text-lg font-bold mb-1">{title}</h2>
      <p className="text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{children}</p>
    </section>
  );
}
