/** The person's photo, or their first letter. */
import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'

export default function Avatar({ size = 40, photo }) {
  const { user } = useAuth()
  const { profile } = useApp()
  const [broken, setBroken] = useState(null)
  // '' means the person removed it; undefined means they never chose one
  const src = photo ?? profile?.photo ?? user?.avatar
  const name = profile?.displayName || user?.displayName || '?'

  return src && broken !== src ? (
    <img
      src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(src)}
      className="rounded-full object-cover flex-shrink-0" style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden="true" className="rounded-full flex items-center justify-center font-bold flex-shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.42, background: 'var(--accent)', color: 'var(--on-accent)' }}
    >
      {name[0].toUpperCase()}
    </span>
  )
}
