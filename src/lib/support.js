import { hasWidget } from '../hooks/useWidget'
import appVersion from './appVersion.json'

/** Already public on the terms and privacy pages. */
export const SUPPORT_EMAIL = 'dipzspell.ai@gmail.com'

const place = hasWidget ? 'Android app' : 'website'
export const feedbackLink = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('LNbook feedback')}&body=${encodeURIComponent(`\n\n\n—\nLNbook ${appVersion.name}, ${place}`)}`

/** Newest first. Add an entry with every new appVersion.json. */
export const CHANGES = [
  {
    version: '1.37',
    items: ['The watch version updates to the watch version again, so notifications and calls on your watch stay'],
  },
  {
    version: '1.36',
    items: ['Updates now come without the part that Play Protect blocks', 'Notifications and calls on a Fastrack watch are only in the watch version. Get it under More → Settings → Fastrack watch'],
  },
  {
    version: '1.35',
    items: ['Put your life, year or goal calendar on the lock screen of your phone. It gets its new dot every night. Turn it on in More → Life calendar'],
  },
  {
    version: '1.34',
    items: ['Life calendar: your life in weeks, the year in days, and the days until your goal, as dots. In More, and as three new home screen widgets'],
  },
  {
    version: '1.33',
    items: ['Put your own name on a watch face. Six new faces are made around it: Neon, Jersey, Truck, Movie, Boarding and Halo', 'Your name also fits on Vinyl, Circuit, Terminal and Notebook'],
  },
  {
    version: '1.32',
    items: ['Six new watch faces that show the time in their own way: Orbit, Koi pond, Cat, Mela, Discs and Vinyl'],
  },
  {
    version: '1.31',
    items: ['The second hand on watch faces is a plain, thin hand: nothing behind it. The glow is off unless you turn it on'],
  },
  {
    version: '1.30',
    items: ['Six new watch faces: Circuit, Panels, Retro, Terminal, Camp and Notebook', 'Choose a watch face by its picture'],
  },
  {
    version: '1.29',
    items: ['Watch faces with hands: a soft glow follows the second hand. You can turn it off'],
  },
  {
    version: '1.28',
    items: ['On tablets, the menu no longer hides behind the status bar and the taskbar', 'Pages use more of a tablet’s width, and Today has two columns'],
  },
  {
    version: '1.27',
    items: ['Tasks use the whole width of a tablet, so the names of your lists fit'],
  },
  {
    version: '1.26',
    items: ['Tasks look like Google Tasks: a tab for every list, stars, sorting and a folded list of completed tasks', 'A change in Google Tasks shows up within a minute while LNbook is open', 'Change a Google task’s name, details and date in LNbook, and make lists, after updating your Google script once', 'Everything you can connect is in Settings, under Connections'],
  },
  {
    version: '1.25',
    items: ['A version for phones and tablets where Play Protect blocked the app', 'Notifications and calls on a Fastrack watch need the watch version'],
  },
  {
    version: '1.24',
    items: ['Watch faces fill a rectangular screen', 'The gears of the Mechanic face turn with every second', 'Weekday and date sit in the middle of their window'],
  },
  {
    version: '1.23',
    items: ['Fastrack watch: make your own watch face, with hands that move or a digital clock, in six colours or with your photo'],
  },
  {
    version: '1.22',
    items: ['Fastrack watch: a call stays on the watch for as long as it rings',
      'Other notifications wait until the call is over, so that they don’t cover it'],
  },
  {
    version: '1.21',
    items: ['Fastrack watch: connects straight to LNbook and by itself after the first time, with steps, sleep, heart rate, blood oxygen, stress and workouts',
      'On your watch: notifications, who is calling, answering calls, quick replies, music, weather and contacts',
      'From LNbook: alarms, event reminders, water and move reminders, do not disturb and more settings of the watch',
      'Find your watch from the phone, and your phone from the watch'],
  },
  {
    version: '1.20',
    items: ['Google Tasks: see your Google Tasks under Tasks, on Today and in the widgets, and tick them off in either place',
      'Smoother all over: pages open at once, ticks and lists move, and popups close with a pull down',
      'Today starts with your progress, and going back returns you to where you were on the page',
      'Watch: see the model and type of your watch, and calories from Fastrack watches'],
  },
  {
    version: '1.19',
    items: ['Mistakes widget: this month at a glance, with buttons to add one or undo it from the home screen',
      'Focus timer widget: start studying, take a break or stop right on the home screen',
      'Three more Study widgets: daily goal, time by subject, and the whole month',
      'Take a break in the middle of a study session; the time so far is saved'],
  },
  {
    version: '1.18',
    items: ['Mistakes: mark the days you made one, see each month and year with its percentage, and bring in the dates you already have in a sheet'],
  },
  {
    version: '1.17',
    items: ['Study timer: study in sessions with breaks, see the hours for each subject, and reach a daily goal. It keeps the right time with the phone locked, and has its own widget'],
  },
  {
    version: '1.16',
    items: ['Every widget now comes in Small, Medium and Large, and shows more as you make it bigger. Small Gym and Habits are just the month'],
  },
  {
    version: '1.15',
    items: ['Countdowns: see how many days are left until an exam, a trip or a birthday, on Today and with a new home screen widget'],
  },
  {
    version: '1.14',
    items: ['A first-day guide for new accounts: choose habits, turn on reminders and add a widget. You can open it any time from Help'],
  },
  {
    version: '1.13',
    items: ['App lock: ask for a PIN, or your fingerprint in the Android app, when LNbook opens. Turn it on in Profile, Account'],
  },
  {
    version: '1.12',
    items: [
      'Insights: see what goes together in your own days, such as sleep and mood, or sleep and trading results',
      'Links in the weekly review now leave out differences that could be chance',
    ],
  },
  {
    version: '1.11',
    items: [
      'See your heart rate live from a watch over Bluetooth, now also in the Android app',
      'Watch steps for every brand, not only Fastrack',
      'Watch data keeps syncing while the app is open, and catches up on the last 30 days if you were away',
    ],
  },
  { version: '1.10', items: ['When something breaks, the app now tells us by itself, without your name or data, so we can fix it sooner'] },
  {
    version: '1.9',
    items: [
      'A new Account page: change your username, email and mobile number, and see that everything is saved',
      'Restore a backup from a downloaded file',
      'Hold the app icon to go straight to your daily log, habits, tasks or fitness',
      'The app starts faster, and opens at signing in instead of the website’s first page',
    ],
  },
  { version: '1.8', items: ['Security updates'] },
  { version: '1.7', items: ['Today widget: tap a habit once for done, twice for missed, three times to clear it'] },
  { version: '1.6', items: ['A Plans page that shows what is free and what is in Pro'] },
  {
    version: '1.5',
    items: [
      'A new Profile page, with your photo, password and settings in clear groups',
      'Four new home screen widgets: Water, Tasks, Streaks and This week',
      'Forgot your password? You can now set a new one yourself',
      'Your download now includes your journal and trades, and works in the Android app',
      'The back button goes back a page instead of closing the app',
      'A help page with answers to common questions',
    ],
  },
  { version: '1.4', items: ['The Android app tells you when a newer version is ready'] },
  { version: '1.3', items: ['A new app icon', 'Install LNbook from the website'] },
]
