/** Pricing.jsx — public /pricing page. Signed-in people get /plans, where they can pay. */
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import PlanCards from '../../components/PlanCards'
import PublicPageCard from '../../components/PublicPageCard'

export default function Pricing() {
  const { user } = useAuth()
  if (user) return <Navigate to="/plans" replace />
  return (
    <PublicPageCard title="Pricing" subtitle="Prices in Indian rupees">
      <PlanCards action={() => <Link id="pricing-start" to="/login" className="glass-btn glass-btn-accent w-full text-[15px] font-bold">Create an account</Link>} />
      <p className="text-sm mt-4 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>You buy Pro inside your account, for a month or a year at a time. It doesn’t renew by itself.</p>
    </PublicPageCard>
  )
}
