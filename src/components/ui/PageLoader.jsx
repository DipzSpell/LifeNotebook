/** Inside the app, where the menus stay on screen. */
export default function PageLoader() {
  return (
    <div role="status" aria-label="Loading" className="appear-late min-h-[60vh] flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 animate-spin" style={{ borderColor: 'var(--border-subtle)', borderTopColor: 'var(--accent)' }} />
    </div>
  )
}
