/** Draws its children only once they are about to be scrolled into view, so that a page full of charts opens at once. */
import { startTransition, useEffect, useRef, useState } from 'react'

export default function WhenSeen({ children, className }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    // Told after the first paint, also for what is on screen already
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      startTransition(() => setSeen(true)) // in small steps, so scrolling isn't held up
      watcher.disconnect()
    }, { rootMargin: '150px' })
    watcher.observe(ref.current)
    return () => watcher.disconnect()
  }, [])
  return <div ref={ref} className={className}>{seen && <div className="appear h-full">{children}</div>}</div>
}
