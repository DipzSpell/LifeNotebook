import { Link } from "react-router-dom";
import { FEATURE_INFO } from "../../lib/featureInfo";
import Reveal from "./Reveal";

export default function FeaturesSection() {
  return (
    <section id="features" className="py-20 sm:py-28 px-4">
      <div className="max-w-3xl mx-auto text-center mb-14">
        <Reveal delay={0.05}>
          <h2 className="text-3xl sm:text-4xl font-display font-bold " style={{ color: "var(--text-primary)" }}>
            Keep everything in one place
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-3 text-sm sm:text-base" style={{ color: "var(--text-secondary)" }}>
            Tap one to see what it does.
          </p>
        </Reveal>
      </div>

      <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4">
        {FEATURE_INFO.map((f, i) => (
          <Reveal key={f.slug} delay={i * 0.05}>
            <Link
              to={`/about/${f.slug}`}
              className="glass-card p-5 flex flex-col items-start h-full transition-transform hover:-translate-y-1"
            >
              <span className="text-2xl mb-3">{f.icon}</span>
              <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>{f.label}</p>
              <p className="text-sm mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>{f.tagline}</p>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
