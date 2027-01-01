/** InstallPrompt.jsx — offers the app a moment after opening the website. */
import { useEffect, useState } from 'react'
import { Download, Share } from 'lucide-react'
import Modal from './ui/Modal'
import { APK, SITE, WATCH_APK, closeInstall, installWebsite, isSnoozed, openInstall, snooze, useInstall } from '../lib/install'

const WAIT = 3000
const TEXT = {
  android: 'Get the Android app for home screen widgets and reminders. Already have version 1.15 or older? Open it once while online, so that everything is saved to your account, then remove it before you install this one.',
  ios: 'Put LNbook on your home screen and open it like an app.',
  update: 'A newer version of the app is ready. Your data and widgets stay as they are.',
  computer: 'LNbook opens in its own window, without browser tabs.',
}

function Steps({ children }) {
  return (
    <ol className="space-y-3">
      {children.map((step, i) => (
        <li key={i} className="flex items-start gap-3 text-[15px]" style={{ color: 'var(--text-primary)' }}>
          <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold" style={{ background: 'var(--tint-tasks)' }}>{i + 1}</span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  )
}

export default function InstallPrompt() {
  const { way, open, newVersion, hasWatchEdition } = useInstall()
  const [downloading, setDownloading] = useState(null) // the name of the file

  useEffect(() => {
    if (!way || isSnoozed()) return
    let timer
    const offer = () => {
      // Don't cover something the person is already doing
      if (document.querySelector('[role="dialog"]') || document.activeElement?.matches('input, textarea, select')) timer = setTimeout(offer, WAIT)
      else openInstall()
    }
    timer = setTimeout(offer, WAIT)
    return () => clearTimeout(timer)
  }, [way])

  const newFile = hasWatchEdition ? WATCH_APK : APK // the same edition again
  const close = () => { closeInstall(); setDownloading(null) }
  const download = (file) => () => { snooze(way === 'update' ? 1 : 90); setDownloading(file) }

  return (
    <Modal
      isOpen={open && !!way} onClose={close} size="sm" title={way === 'update' ? (downloading ? 'Finish updating' : `Update to ${newVersion}`) : downloading ? 'Finish installing' : 'Install LNbook'}
      footer={
        <>
          <button id="install-later" onClick={close} className="glass-btn flex-1 text-sm font-semibold">{downloading || way === 'ios' ? 'Close' : 'Not now'}</button>
          {way === 'android' && !downloading && (
            <a id="install-android" href={`/${APK}`} download={APK} onClick={download(APK)} className="glass-btn glass-btn-accent flex-1 text-sm font-bold">
              <Download size={18} aria-hidden="true" /> Download app
            </a>
          )}
          {/* No download attribute: the app hands this address to the browser */}
          {way === 'update' && !downloading && (
            <a id="install-update" href={`${SITE}/${newFile}`} onClick={download(newFile)} className="glass-btn glass-btn-accent flex-1 text-sm font-bold">
              <Download size={18} aria-hidden="true" /> Update
            </a>
          )}
          {way === 'computer' && (
            <button id="install-website" onClick={installWebsite} className="glass-btn glass-btn-accent flex-1 text-sm font-bold">
              <Download size={18} aria-hidden="true" /> Install
            </button>
          )}
        </>
      }
    >
      {downloading ? (
        <Steps>
          {[
            `When the download ends, open ${downloading} from the notification or your Downloads.`,
            `If Android asks, allow your browser to install apps, then tap ${way === 'update' ? 'Update' : 'Install'}.`,
            way === 'update' ? 'Open LNbook again. You stay signed in.' : 'Open LNbook, sign in with the same account, and go to More → Widgets.',
          ]}
        </Steps>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <img src="/icons/apple-touch-icon.png" alt="" className="w-16 h-16 rounded-2xl flex-shrink-0" />
            <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>{TEXT[way]}</p>
          </div>
          {way === 'android' && (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Want calls and messages on a Fastrack watch? <a id="install-watch" href={`/${WATCH_APK}`} download={WATCH_APK} onClick={download(WATCH_APK)} className="font-semibold underline" style={{ color: 'var(--text-primary)' }}>Get the watch version</a>. Play Protect may block it, because it can read notifications.
            </p>
          )}
          {way === 'update' && hasWatchEdition && (
            <p id="install-editions" className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              This is the watch version, with notifications and calls on your watch. If Play Protect blocks it, <a id="update-normal" href={`${SITE}/${APK}`} onClick={download(APK)} className="font-semibold underline" style={{ color: 'var(--text-primary)' }}>get the normal version</a>, which leaves those out.
            </p>
          )}
          {way === 'ios' && (
            <Steps>
              {[
                <>Tap Share <Share size={16} className="inline align-text-bottom" aria-hidden="true" /> in your browser.</>,
                'Choose Add to Home Screen.',
                'Tap Add.',
              ]}
            </Steps>
          )}
        </>
      )}
    </Modal>
  )
}
