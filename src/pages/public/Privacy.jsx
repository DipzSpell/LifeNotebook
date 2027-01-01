/**
 * Privacy.jsx — public /privacy page. Describes what's actually collected
 * and how it's actually stored, matching the real auth/DB implementation
 * (Supabase + RLS, Google/GitHub OAuth, no ad network or analytics-for-sale
 * anywhere in this codebase) rather than generic privacy-policy filler.
 */
import PublicPageCard, { TextSection as Section } from "../../components/PublicPageCard";

export default function Privacy() {
  return (
    <PublicPageCard title="Privacy Policy" subtitle="Last updated: January 2027">
      <Section title="What we collect">
        Account info you provide at signup (name, userid, email, and optionally a mobile number — email is always
        required), or whatever your OAuth provider (Google/GitHub) shares when you sign in that way — typically
        your name, email, and profile photo. Beyond that, we only store what you actively log inside the app:
        habits, journal entries, fitness data, trades, and tasks. If you add a profile photo, date of birth, height or
        weight, those are stored too. The Android app also reads steps, heart rate, sleep and calories burned from
        Health Connect, only after you allow it. If you connect a watch over Bluetooth, we store its heart rate every few minutes.
        From a watch that is connected directly we also store steps, sleep and calories. Its blood oxygen, stress and workouts stay on your phone.
        If you turn on notifications for your watch, the app passes your phone’s notifications and the names of callers to the watch. It doesn’t store them or send them to us.
        If you turn on weather for your watch, the name of your town goes to Open-Meteo, a weather service.
      </Section>
      <Section title="When something goes wrong">
        If LNbook breaks, it sends us a short report: the error, the page, the app version, and the type of phone or
        browser. It has no name, email or account in it, and we remove quoted text and long numbers from the error first. We use it only to fix the problem.
      </Section>
      <Section title="What we don't collect">
        No ad network, no third-party analytics-for-sale, no cross-site trackers. Your mobile number, if you add
        one, is stored as a login lookup key only — it is never SMS-verified and never used for marketing contact.
      </Section>
      <Section title="How it's stored">
        All data lives in a Supabase-managed Postgres database with Row Level Security enabled on every table —
        the database itself enforces that a query can only ever return rows belonging to the signed-in account
        making it. Passwords are handled entirely by Supabase Auth; this app never sees or stores a plaintext
        password.
      </Section>
      <Section title="Third parties">
        If you choose "Continue with Google" or "Continue with GitHub," those providers process your
        authentication per their own privacy policies. Supabase is the backend infrastructure provider. If you connect a Google Sheet, your data is
        sent to that sheet. If you connect Google Tasks, your tasks are copied from Google into your account here, and ticks, edits, deletions, new lists
        and the tasks you choose to add are sent back. If you buy Pro, Razorpay handles the payment and gets your name and email; we keep the plan,
        amount, date and payment ID, and never see your card or bank details. Nobody is paid to share your data onward, and nothing in this app sells or rents your data to anyone.
      </Section>
      <Section title="Your control over your data">
        In Settings, under Account, you can download everything as a file, put that file back, delete all your data, or delete your whole account.
        You can also ask us to delete your account at the email below.
      </Section>
      <Section title="Changes">
        This policy may be updated as the app evolves. Material changes will be reflected here with an updated
        date at the top of this page.
      </Section>
      <Section title="Contact">
        Questions about this policy or a data deletion request: dipzspell.ai@gmail.com.
      </Section>
    </PublicPageCard>
  );
}
