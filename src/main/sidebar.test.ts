import { describe, expect, it } from 'vitest'
import { routeForPath, sidebarUrl, sidebarWidth, SIDEBAR_ROUTES } from '@shared/sidebar'
import { buildContentCss } from './content-css'

describe('the sidebar', () => {
  it('opens only its own SoundCloud pages', () => {
    expect(sidebarUrl('likes')).toBe('https://soundcloud.com/you/likes')
    expect(sidebarUrl('https://evil.example')).toBeNull()
    expect(sidebarUrl(undefined)).toBeNull()
    for (const route of SIDEBAR_ROUTES) expect(route.path.startsWith('/')).toBe(true)
  })

  it('marks the page you are on, the longest match first', () => {
    expect(routeForPath('/discover')).toBe('home')
    expect(routeForPath('/')).toBe('home')
    expect(routeForPath('/you/likes')).toBe('likes')
    expect(routeForPath('/you/library')).toBe('library')
    expect(routeForPath('/someone/a-track')).toBeNull()
  })

  it('is as wide as its style, and nothing when off', () => {
    expect(sidebarWidth('labels')).toBeGreaterThan(sidebarWidth('icons'))
    expect(sidebarWidth('off')).toBe(0)
    expect(sidebarWidth('nonsense')).toBe(0)
  })

  it('takes what the sidebar replaces off the page, only while it shows', () => {
    const css = buildContentCss({ fullWidth: true, reserve: null, cleanPage: true })
    expect(css).toContain('.header__logo')
    expect(css).toContain('.l-footer')
    // The page is moved beside the sidebar by layout(), never padded (that overflowed it).
    expect(css).not.toMatch(/#app\s*\{[^}]*padding-left/)
    expect(buildContentCss({ fullWidth: true, reserve: null })).not.toContain('.header__logo,')
  })
})
