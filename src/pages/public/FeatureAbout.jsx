/**
 * FeatureAbout.jsx — public /about/:slug page. One page, driven by
 * src/lib/featureInfo.js, describing what a given login-page pill (Log,
 * Journal, Fitness, ...) actually does and how to use it.
 */
import { useParams, Navigate, Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import PublicPageCard from "../../components/PublicPageCard";
import { getFeatureInfo } from "../../lib/featureInfo";

export default function FeatureAbout() {
  const { slug } = useParams();
  const feature = getFeatureInfo(slug);

  if (!feature) return <Navigate to="/login" replace />;

  return (
    <PublicPageCard icon={feature.icon} title={feature.label} subtitle={feature.tagline}>
      <p className="text-base leading-relaxed mb-6" style={{ color: "var(--text-secondary)" }}>{feature.description}</p>

      <h2 className="text-lg font-bold mb-3">How to use it</h2>
      <ul className="space-y-3">
        {feature.howTo.map((step) => (
          <li key={step} className="flex gap-3">
            <CheckCircle2 size={20} className="flex-shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
            <span className="text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{step}</span>
          </li>
        ))}
      </ul>

      <Link to="/login" className="glass-btn glass-btn-accent mt-8 w-full sm:w-auto sm:px-6 text-base font-bold">
        Start with {feature.label}
      </Link>
    </PublicPageCard>
  );
}
