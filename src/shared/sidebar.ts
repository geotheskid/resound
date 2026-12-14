/**
 * The sidebar: a pill-shaped rail of our own at the left of the window, in place of
 * SoundCloud's header links. Each entry is a SoundCloud page, opened by a page load in the
 * content view, never by clicking anything in SoundCloud's page (CLAUDE.md §7).
 *
 * Pure: the routes, which one a URL is on, and the widths, all tested.
 */

export type SidebarRoute = {
  id: string
  label: string
  /** The path on soundcloud.com. */
  path: string
  /** Paths that also count as this entry being current. */
  also?: readonly string[]
}

export const SIDEBAR_ROUTES: readonly SidebarRoute[] = [
  { id: 'home', label: 'Home', path: '/discover', also: ['/'] },
  { id: 'feed', label: 'Feed', path: '/feed', also: ['/stream'] },
  { id: 'search', label: 'Search', path: '/search' },
  { id: 'library', label: 'Library', path: '/you/library' },
  { id: 'likes', label: 'Likes', path: '/you/likes' },
  { id: 'playlists', label: 'Playlists', path: '/you/sets' },
  { id: 'albums', label: 'Albums', path: '/you/albums' },
  { id: 'following', label: 'Following', path: '/you/following' },
  { id: 'history', label: 'History', path: '/you/history' },
  { id: 'charts', label: 'Charts', path: '/charts/top' }
]

export type SidebarStyle = 'labels' | 'icons' | 'off'

/** The view's width in window pixels: the pill and the gap around it. */
export function sidebarWidth(style: string): number {
  if (style === 'labels') return 212
  if (style === 'icons') return 84
  return 0
}

/** The URL to load for a route id, or null for anything that is not one. */
export function sidebarUrl(id: unknown): string | null {
  if (typeof id !== 'string') return null
  const route = SIDEBAR_ROUTES.find((r) => r.id === id)
  return route ? `https://soundcloud.com${route.path}` : null
}

/** Which entry a page is on, or null: the longest matching path wins. */
export function routeForPath(path: string): string | null {
  let best: { id: string; length: number } | null = null
  for (const route of SIDEBAR_ROUTES) {
    for (const p of [route.path, ...(route.also ?? [])]) {
      const hit = p === '/' ? path === '/' : path === p || path.startsWith(`${p}/`)
      if (hit && (!best || p.length > best.length)) best = { id: route.id, length: p.length }
    }
  }
  return best?.id ?? null
}
