/** ScrollMemory.jsx — a new page opens at its top; going back returns to where you were. */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const places = new Map() // history entry -> how far down it was

export default function ScrollMemory() {
  const { key, pathname } = useLocation()
  const back = useNavigationType() === 'POP'
  const keyRef = useRef(key)

  useEffect(() => {
    const remember = () => places.set(keyRef.current, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [])

  // `instant`: the page's own smooth scrolling would show it running past
  useLayoutEffect(() => {
    keyRef.current = key
    window.scrollTo({ top: (back && places.get(key)) || 0, behavior: 'instant' })
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps -- only when the page changes

  return null
}
