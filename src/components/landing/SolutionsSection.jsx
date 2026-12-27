import Reveal from "./Reveal";

const POINTS = [
  { icon: "🔥", text: "Habits, gym and tasks all count towards one daily score." },
  { icon: "📊", text: "See your day on one screen instead of in five different apps." },
  { icon: "🎮", text: "Points, badges and streaks make logging fun." },
];

function MockDashboardCard() {
  return (
    <div className="glass-card p-5 sm:p-7 max-w-lg mx-auto text-left">
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>Good morning</p>
          <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>You're on a 12-day streak</p>
        </div>
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold"
          style={{ background: "conic-gradient(var(--accent) 78%, var(--border-subtle) 0)", color: "var(--text-primary)" }}
        >
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs" style={{ background: "var(--bg-elevated)" }}>78%</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Habits", val: "6/8", tint: "var(--tint-tasks)" },
          { label: "Steps", val: "8.4k", tint: "var(--tint-steps)" },
          { label: "Points", val: "+145", tint: "var(--tint-water)" },
        ].map((tile) => (
          <div key={tile.label} className="rounded-xl p-3 text-center" style={{ background: tile.tint }}>
            <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>{tile.val}</p>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{tile.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SolutionsSection() {
  return (
    <section className="py-20 sm:py-28 px-4">
      <div className="max-w-3xl mx-auto text-center mb-14">
        <Reveal delay={0.05}>
          <h2 className="text-3xl sm:text-4xl font-display font-bold" style={{ color: "var(--text-primary)" }}>
            One place for your whole day
          </h2>
        </Reveal>

        <div className="grid sm:grid-cols-3 gap-5 mt-10 text-left">
          {POINTS.map((p, i) => (
            <Reveal key={p.text} delay={0.1 + i * 0.08} className="glass-card p-5">
              <span className="text-xl">{p.icon}</span>
              <p className="text-base mt-2.5" style={{ color: "var(--text-secondary)" }}>{p.text}</p>
            </Reveal>
          ))}
        </div>
      </div>

      <Reveal delay={0.2}>
        <MockDashboardCard />
      </Reveal>
    </section>
  );
}
