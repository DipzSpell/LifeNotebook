/** In-page links: with hash routes, a plain "#features" link would change the page instead. */
export const scrollToSection = (id) => (e) => {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}
