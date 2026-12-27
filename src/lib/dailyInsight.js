/**
 * dailyInsight.js — one short note for the day, written from yesterday's log.
 */
import { dayProgress } from './habits'

const VARIANTS = {
  // ── HIGH mood + HIGH habits ──────────────────────────────────────────────
  glowing: [
    {
      title: 'Peak Mode Unlocked',
      body: (ctx) =>
        `Yesterday was a ${ctx.mood}/10 focus day${ctx.habitsPct >= 80 ? ` with ${Math.round(ctx.habitsPct)}% habit completion` : ''}. ${ctx.nextMission}`,
    },
    {
      title: 'Momentum is Everything',
      body: (ctx) =>
        `You crushed it — ${ctx.mood}/10 vibe and ${Math.round(ctx.habitsPct)}% habits done. That energy compounds. ${ctx.nextMission} Don't waste the streak.`,
    },
    {
      title: 'You Are That Person',
      body: (ctx) =>
        `${ctx.mood}/10 mood, habits locked in${ctx.steps >= 8000 ? ', steps hit' : ''}. The version of you that shows up every day is building something real. ${ctx.nextMission}`,
    },
  ],

  // ── HIGH mood + LOW habits ───────────────────────────────────────────────
  moodHighHabitsLow: [
    {
      title: 'Good Vibes, Missed Reps',
      body: (ctx) =>
        `You felt great yesterday (${ctx.mood}/10) but habits slipped a bit. No shame — channel that mood energy into structure today. ${ctx.nextMission}`,
    },
    {
      title: 'Vibe ≠ Volume',
      body: (ctx) =>
        `High mood energy (${ctx.mood}/10) — brilliant. But habits at ${Math.round(ctx.habitsPct)}% means there's untapped potential. Pair your vibe with your discipline today. ${ctx.nextMission}`,
    },
  ],

  // ── LOW mood + HIGH habits ───────────────────────────────────────────────
  moodLowHabitsHigh: [
    {
      title: 'Showed Up Anyway',
      body: (ctx) =>
        `Yesterday felt heavy (${ctx.mood}/10), but you completed ${Math.round(ctx.habitsPct)}% of your habits anyway. That's grit. Today, be gentle but keep the structure. ${ctx.nextMission}`,
    },
    {
      title: 'The Quiet Warrior',
      body: (ctx) =>
        `Low mood (${ctx.mood}/10) didn't stop you from showing up — ${Math.round(ctx.habitsPct)}% habits done. You're building identity, not just motivation. ${ctx.nextMission}`,
    },
  ],

  // ── LOW mood + LOW habits ────────────────────────────────────────────────
  reset: [
    {
      title: 'Fresh Slate, Fresh Energy',
      body: () =>
        `Hey, yesterday felt a bit heavy — and that's okay. Today is a full reset. Take a deep breath, log a glass of water, and tackle just one small task. Small wins cascade.`,
    },
    {
      title: 'The Comeback Story Starts Today',
      body: (ctx) =>
        `Not every day is a 10/10. Yesterday was ${ctx.mood > 0 ? `a ${ctx.mood}/10` : 'a quiet one'}. But every sunrise is a reset button. Just do one thing differently. ${ctx.nextMission}`,
    },
    {
      title: 'Give Yourself Grace',
      body: () =>
        `Some days are for recovering, not performing. Yesterday was one of those. Be kind to yourself, hydrate, and ease back in. The streak isn't lost — it's paused.`,
    },
  ],

  // ── NOTES present ────────────────────────────────────────────────────────
  withNotes: [
    {
      title: 'You Took Note of That',
      body: (ctx) =>
        `You left a reflection yesterday: "${ctx.noteSnippet}". Intention is the first step to transformation. ${ctx.nextMission}`,
    },
    {
      title: 'Words Have Power',
      body: (ctx) =>
        `Yesterday you wrote: "${ctx.noteSnippet}". That self-awareness is rare. Keep channeling it. ${ctx.nextMission}`,
    },
  ],

  // ── DEFAULT / BALANCED ───────────────────────────────────────────────────
  balanced: [
    {
      title: 'Steady Flow, Keep Going',
      body: (ctx) =>
        `Yesterday had a quiet rhythm. Not every day needs to be explosive — consistency is the real superpower. ${ctx.nextMission}`,
    },
    {
      title: 'Building in the Background',
      body: () =>
        `No log from yesterday? No problem — today is your canvas. Pick one habit, one task, one win. That's how the best days start.`,
    },
  ],
}

// ─── Next mission helper ──────────────────────────────────────────────────────
function buildNextMission(pendingHigh, pendingMedium, habitsPct) {
  if (pendingHigh.length > 0) {
    return `Today's mission: Tackle "${pendingHigh[0].title}" (High priority)!`
  }
  if (pendingMedium.length > 0) {
    return `Today's mission: Work on "${pendingMedium[0].title}".`
  }
  if (habitsPct < 50 && habitsPct > 0) {
    return "Today's mission: Focus on completing your daily habits."
  }
  return "Today: look after yourself and take an easy win."
}

// ─── Pick variant (deterministic-random per day) ──────────────────────────────
function pickVariant(pool, seed) {
  return pool[seed % pool.length]
}

// ─── Core generator ───────────────────────────────────────────────────────────
export function generateDailyInsight(yesterdayLog, yesterdayFitness, goodHabits, yesterdayKey, pendingHigh, pendingMedium) {
  const mood = yesterdayLog?.mood || 0
  const steps = yesterdayFitness?.steps || yesterdayLog?.steps || 0
  const rawNotes = yesterdayLog?.notes || ''
  const noteSnippet = rawNotes.length > 60 ? rawNotes.slice(0, 57) + '…' : rawNotes

  // Habits %
  const { done, total } = dayProgress(goodHabits, yesterdayKey)
  // A day with nothing planned is a day kept
  const habitsPct = total ? (done / total) * 100 : goodHabits.length ? 100 : 0

  // Seed for deterministic-per-day randomness: sum of char codes in yesterdayKey
  const seed = yesterdayKey.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)

  const nextMission = buildNextMission(pendingHigh, pendingMedium, habitsPct)

  const ctx = {
    mood, steps, habitsPct, noteSnippet, nextMission,
  }

  // Choose variant pool based on context
  let pool
  if (noteSnippet && Math.random() < 0.4) {
    pool = VARIANTS.withNotes
  } else if (mood >= 7 && habitsPct >= 65) {
    pool = VARIANTS.glowing
  } else if (mood >= 7 && habitsPct < 50) {
    pool = VARIANTS.moodHighHabitsLow
  } else if (mood > 0 && mood <= 5 && habitsPct >= 65) {
    pool = VARIANTS.moodLowHabitsHigh
  } else if ((mood > 0 && mood <= 5) || (habitsPct < 40 && goodHabits.length > 0)) {
    pool = VARIANTS.reset
  } else {
    pool = VARIANTS.balanced
  }

  const variant = pickVariant(pool, seed)
  const bodyText = variant.body(ctx)

  return { title: variant.title, body: bodyText }
}
