/** FaceSheet.jsx — makes a watch face and puts it on the watch. */
import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { storage } from '../../lib/storage'
import { askWatch, putFace } from '../../lib/watchLink'
import { facePlaces } from '../../lib/watchFace'
import { drawFace, FACE_COLOURS, FACE_STYLES, hasHands, hasName, makeFace } from '../../lib/watchFaceArt'
import Modal from '../ui/Modal'
import { Group, SwitchRow } from '../ui/SettingsList'

const NAME_KEY = 'watch_face_name'
const TEXT = { color: 'var(--text-secondary)' }

/** What the face has to fit, from what the watch says about itself. */
function screenOf(info) {
  const { width, height } = info
  if (!(width >= 120 && width <= 600 && height >= 120 && height <= 600)) throw new Error('This watch doesn’t say how big its screen is, so LNbook can’t make a face for it.')
  const round = info.shape === 1
  const previewWidth = info.previewWidth || Math.round(width * 0.6)
  const previewHeight = info.previewHeight || Math.round(height * 0.6)
  return { width, height, round, newer: info.pixels === 1, previewWidth, previewHeight, previewCorner: info.previewCorner || (round ? previewWidth / 2 : 0) }
}

/** A small picture of a design, to choose it by. */
function Design({ id, label, colour, screen, name, chosen, disabled, onClick }) {
  const canvas = useRef(null)
  const drawn = useRef(false)
  useEffect(() => {
    if (id === 'photo') return
    // One after the other, so that the sheet opens at once; later, when the name is typed
    const soon = setTimeout(() => {
      drawn.current = true
      if (canvas.current) drawFace(screen, { style: id, colour, turn: true, name }).paint(canvas.current.getContext('2d'), new Date(2027, 0, 20, 10, 8, 36))
    }, drawn.current ? 500 : 30)
    return () => clearTimeout(soon)
  }, [id, colour, screen, name])
  const shape = { borderRadius: screen.round ? '50%' : 14, aspectRatio: `${screen.width} / ${screen.height}`, background: '#000' }
  return (
    <button type="button" id={`face-${id}`} aria-pressed={chosen} disabled={disabled} onClick={onClick} className="flex flex-col items-center gap-1 p-1.5 rounded-2xl text-xs font-semibold"
      style={{ border: `2px solid ${chosen ? 'var(--accent)' : 'transparent'}`, color: chosen ? 'var(--accent)' : 'var(--text-secondary)' }}>
      {id === 'photo'
        ? <span className="w-full flex items-center justify-center" style={{ ...shape, background: 'var(--bg-glass)', color: 'var(--text-primary)' }}><ImagePlus size={22} aria-hidden="true" /></span>
        : <canvas ref={canvas} width={screen.width} height={screen.height} aria-hidden="true" className="w-full" style={shape} />}
      {label}
    </button>
  )
}

export default function FaceSheet({ onClose, done }) {
  const { profile } = useApp()
  const { user } = useAuth()
  const [name, setName] = useState(() => storage.get(NAME_KEY, user?.uid) ?? (profile?.displayName || user?.displayName || '').trim().split(/\s+/)[0].slice(0, 20))
  const [screen, setScreen] = useState(null)
  const [places, setPlaces] = useState([])
  const [place, setPlace] = useState('')
  const [style, setStyle] = useState(FACE_STYLES[0][0])
  const [colour, setColour] = useState(FACE_STYLES[0][2])
  const [picked, setPicked] = useState(false) // a colour; until then each design shows its own
  const [turn, setTurn] = useState(true)
  const [trail, setTrail] = useState(false)
  const [picture, setPicture] = useState(null)
  const [progress, setProgress] = useState(null) // null while nothing is sent
  const [error, setError] = useState('')
  const canvas = useRef(null)
  const sending = progress !== null
  const choice = { style, colour, picture, turn, trail, name }

  useEffect(() => {
    let closed = false
    const look = async () => {
      const fits = screenOf(await askWatch('info'))
      const has = facePlaces(await askWatch('face'))
      if (closed) return
      setScreen(fits)
      setPlaces(has)
      setPlace((has.find(p => p.now) || has[1] || has[0])?.id || '')
    }
    look().catch(err => { if (!closed) setError(err.message) })
    return () => { closed = true }
  }, [])

  useEffect(() => {
    if (!screen || !canvas.current) return
    const { paint } = drawFace(screen, { style, colour, picture, turn, trail, name })
    const show = () => canvas.current && paint(canvas.current.getContext('2d'), new Date())
    show()
    const clock = setInterval(show, 1000) // as often as the watch moves its hands
    return () => clearInterval(clock)
  }, [screen, style, colour, picture, turn, trail, name])

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      setPicture(await createImageBitmap(file))
      setError('')
    } catch { setError('This picture can’t be opened. Choose another one.') }
  }

  const send = async () => {
    setError('')
    setProgress(0)
    try {
      await putFace(makeFace(screen, choice), place, setProgress)
      done('Your new face is on the watch')
    } catch (err) {
      setError(err.message)
      setProgress(null)
    }
  }

  return (
    <Modal isOpen onClose={sending ? () => {} : onClose} title="Watch face" size="sm">
      {!screen && !error && <p role="status" className="text-[15px]">Asking the watch…</p>}
      {screen && (
        <div className="space-y-4">
          <canvas ref={canvas} id="face-shown" width={screen.width} height={screen.height} role="img" aria-label="How the face looks" className="block mx-auto"
            style={{ width: 208, border: '6px solid #17191d', background: '#000', borderRadius: screen.round ? '50%' : 36 }} />
          {hasName(style) && (
            <div>
              <label htmlFor="face-name" className="section-label block mb-1.5">Name on the face</label>
              <input id="face-name" className="glass-input" value={name} maxLength={20} placeholder="Your name" autoComplete="off" disabled={sending}
                onChange={e => { setName(e.target.value); storage.set(NAME_KEY, e.target.value, user?.uid) }} />
            </div>
          )}
          <div role="group" aria-label="Design" className="grid grid-cols-4 gap-1">
            {FACE_STYLES.map(([id, label, own]) => (
              <Design
                key={id} id={id} label={label} colour={own} screen={screen} name={hasName(id) ? name : ''} chosen={style === id} disabled={sending}
                onClick={() => { setStyle(id); if (!picked) setColour(own) }}
              />
            ))}
          </div>
          {hasHands(style) && (
            <Group>
              <SwitchRow id="face-trail" label="Glow behind the second hand" sub="Makes its steps look softer" value={trail} onChange={sending ? () => {} : setTrail} />
              {style === 'mechanic' && <SwitchRow id="face-turn" label="Gears turn" sub="With every second" value={turn} onChange={sending ? () => {} : setTurn} />}
            </Group>
          )}
          {style === 'photo' && (
            <label className="glass-btn w-full text-sm font-bold cursor-pointer"><ImagePlus size={18} aria-hidden="true" /> {picture ? 'Choose another photo' : 'Choose a photo'}
              <input id="face-file" type="file" accept="image/*" className="sr-only" disabled={sending} onChange={choose} />
            </label>
          )}
          <div role="group" aria-label="Colour" className="flex justify-between">
            {FACE_COLOURS.map(([name, hex]) => (
              <button key={hex} type="button" aria-label={name} aria-pressed={colour === hex} disabled={sending} onClick={() => { setColour(hex); setPicked(true) }} className="w-10 h-11 rounded-full flex items-center justify-center"
                style={{ border: `2px solid ${colour === hex ? 'var(--text-primary)' : 'transparent'}` }}>
                <span className="w-8 h-8 rounded-full" style={{ background: hex, border: '1px solid var(--text-muted)' }} />
              </button>
            ))}
          </div>
          {places.length > 0 && (
            <div>
              <label htmlFor="face-place" className="section-label block mb-1.5">Replaces</label>
              <select id="face-place" className="glass-input" value={place} disabled={sending} onChange={e => setPlace(e.target.value)}>
                {places.map(p => <option key={p.number} value={p.id}>Added face {p.number}{p.now ? ' (showing now)' : ''}</option>)}
              </select>
            </div>
          )}
          {sending ? (
            <div role="status">
              <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-glass)' }}><div className="h-full" style={{ width: `${progress}%`, background: 'var(--accent)' }} /></div>
              <p className="text-sm mt-2">{progress}% sent. This takes a few minutes. Keep the watch near and LNbook open.</p>
            </div>
          ) : (
            <>
              <p className="text-sm" style={TEXT}>The time, hands, weekday and date are live. Steps, battery and weather can’t be shown on a face. The face it replaces can be added again in the Fastrack app.</p>
              <button id="face-send" disabled={style === 'photo' && !picture} onClick={send} className="glass-btn glass-btn-accent w-full text-[15px] font-bold">Put it on my watch</button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
    </Modal>
  )
}
