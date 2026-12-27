/** LandingPage.jsx — public page at "/" for signed-out visitors. */
import LandingNav from "../components/landing/LandingNav";
import HeroSection from "../components/landing/HeroSection";
import SolutionsSection from "../components/landing/SolutionsSection";
import FeaturesSection from "../components/landing/FeaturesSection";
import DataFlowSection from "../components/landing/DataFlowSection";
import PricingSection from "../components/landing/PricingSection";
import LandingFooter from "../components/landing/LandingFooter";

export default function LandingPage() {
  return (
    <div className="overflow-x-clip" style={{ background: "var(--bg-base)", color: "var(--text-primary)" }}>
      <LandingNav />
      <HeroSection />
      <SolutionsSection />
      <FeaturesSection />
      <DataFlowSection />
      <PricingSection />
      <LandingFooter />
    </div>
  );
}
