// Minimal hash-based router: #/historik, #/spil, ...
// Hash routing works on GitHub Pages without any server configuration.

export type Route = 'hjem' | 'historik' | 'spil' | 'spillere' | 'indtast' | 'indstillinger'

const routes: Route[] = ['hjem', 'historik', 'spil', 'spillere', 'indtast', 'indstillinger']

function parse(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split('/')[0]
  return (routes as string[]).includes(name) ? (name as Route) : 'hjem'
}

export const router = $state({ route: parse(location.hash) })

window.addEventListener('hashchange', () => {
  router.route = parse(location.hash)
  window.scrollTo(0, 0)
})

export function go(route: Route) {
  location.hash = `/${route}`
}
