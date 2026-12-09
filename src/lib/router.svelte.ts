// Minimal hash-based router: #/historik, #/historik/<game-id>, #/indtast/<game-id>, ...
// Hash routing works on GitHub Pages without any server configuration.

export type Route = 'hjem' | 'historik' | 'spil' | 'spillere' | 'indtast' | 'indstillinger'

const routes: Route[] = ['hjem', 'historik', 'spil', 'spillere', 'indtast', 'indstillinger']

function parse(hash: string): { route: Route; param: string | null } {
  const [name, param] = hash.replace(/^#\/?/, '').split('/')
  const route = (routes as string[]).includes(name) ? (name as Route) : 'hjem'
  return { route, param: param ? decodeURIComponent(param) : null }
}

export const router = $state(parse(location.hash))

window.addEventListener('hashchange', () => {
  Object.assign(router, parse(location.hash))
  window.scrollTo(0, 0)
})

export function go(route: Route, param?: string) {
  location.hash = param ? `/${route}/${encodeURIComponent(param)}` : `/${route}`
}

/** Like `go`, but replaces the current history entry (no "back" to the page we leave). */
export function replace(route: Route, param?: string) {
  const hash = param ? `#/${route}/${encodeURIComponent(param)}` : `#/${route}`
  history.replaceState(null, '', hash)
  Object.assign(router, parse(hash))
  window.scrollTo(0, 0)
}
