/** PricingSection.jsx — Free and Pro on the start page. */
import { Link } from "react-router-dom";
import PlanCards from "../PlanCards";

export default function PricingSection() {
  return (
    <section id="pricing" className="py-20 sm:py-28 px-4">
      <div className="max-w-2xl mx-auto text-center mb-8">
        <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: "var(--text-primary)" }}>Start free</h2>
        <p className="mt-3 text-base" style={{ color: "var(--text-secondary)" }}>
          Accounts made before Pro goes on sale keep all its features for free.
        </p>
      </div>
      <div className="max-w-3xl mx-auto">
        <PlanCards action={() => <Link to="/login" className="glass-btn glass-btn-accent w-full text-[15px] font-bold">Create an account</Link>} />
      </div>
    </section>
  );
}
