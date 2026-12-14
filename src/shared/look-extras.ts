/**
 * Customize, 0.11.0, pure: animated wallpapers behind SoundCloud's page, the seasons, the day and
 * night looks, the pointer, liquid glass and ReSound's icon. CSS only, like the rest of the page
 * sheet (CLAUDE.md §7): nothing is added to SoundCloud's document but a stylesheet.
 */

export const WALLPAPERS = [
  'none',
  'particles',
  'rain',
  'petals',
  'snow',
  'stars',
  'fireflies',
  'leaves'
] as const
export type Wallpaper = (typeof WALLPAPERS)[number]

/** The wallpaper for a month (0 = January) when "Change with the seasons" is on. */
export function seasonalWallpaper(month: number): Wallpaper {
  if (month === 11 || month <= 1) return 'snow'
  if (month <= 4) return 'petals'
  if (month <= 7) return 'fireflies'
  return 'leaves'
}

export function effectiveWallpaper(
  chosen: string,
  seasonal: boolean,
  month: number
): Wallpaper {
  if (seasonal) return seasonalWallpaper(month)
  return (WALLPAPERS as readonly string[]).includes(chosen) ? (chosen as Wallpaper) : 'none'
}

/** One layer of a wallpaper: a tile of dots or streaks that drifts by exactly its own size. */
type Layer = { image: string; size: number; dx: number; dy: number }

const dot = (x: number, y: number, r: number, colour: string): string =>
  `radial-gradient(circle at ${x}% ${y}%, ${colour} 0 ${r}px, transparent ${r + 1}px)`
const blob = (x: number, y: number, w: number, h: number, colour: string): string =>
  `radial-gradient(${w}px ${h}px at ${x}% ${y}%, ${colour} 0 60%, transparent 100%)`
const streak = (x: number, colour: string): string =>
  `linear-gradient(100deg, transparent calc(${x}% - 1px), ${colour} ${x}%, transparent calc(${x}% + 1px))`

const ACCENT = (a: number): string => `rgb(var(--rz-accent-rgb, 180 140 255) / ${a}%)`

function layersFor(kind: Wallpaper): { layers: Layer[]; seconds: number; twinkle: boolean } {
  switch (kind) {
    case 'particles':
      return {
        seconds: 60,
        twinkle: false,
        layers: [
          {
            image: [
              dot(12, 30, 1.5, ACCENT(55)),
              dot(64, 78, 1, ACCENT(40)),
              dot(88, 18, 2, ACCENT(35))
            ].join(', '),
            size: 260,
            dx: 0,
            dy: -1
          },
          {
            image: [dot(30, 60, 2.5, ACCENT(30)), dot(75, 40, 1.5, ACCENT(45))].join(', '),
            size: 420,
            dx: 0.3,
            dy: -1
          },
          { image: dot(50, 50, 4, ACCENT(18)), size: 640, dx: -0.2, dy: -1 }
        ]
      }
    case 'rain':
      return {
        seconds: 2.4,
        twinkle: false,
        layers: [
          {
            image: [
              streak(20, 'rgb(190 210 255 / 22%)'),
              streak(70, 'rgb(190 210 255 / 16%)')
            ].join(', '),
            size: 180,
            dx: -0.18,
            dy: 1
          },
          { image: streak(45, 'rgb(190 210 255 / 12%)'), size: 300, dx: -0.18, dy: 1 }
        ]
      }
    case 'petals':
      // Four petals a tile at odd spots, over tiles of three unrelated sizes, so no row or
      // column of them lines up (two a tile read as a grid, seen 2026-12-14).
      return {
        seconds: 40,
        twinkle: false,
        layers: [
          {
            image: [
              blob(14, 22, 7, 4, 'rgb(255 183 213 / 55%)'),
              blob(63, 9, 5, 3, 'rgb(255 205 225 / 40%)'),
              blob(38, 71, 6, 3.5, 'rgb(255 195 220 / 45%)'),
              blob(86, 58, 4.5, 2.5, 'rgb(255 183 213 / 35%)')
            ].join(', '),
            size: 310,
            dx: 0.5,
            dy: 1
          },
          {
            image: [
              blob(27, 44, 9, 5, 'rgb(255 170 205 / 35%)'),
              blob(78, 83, 7, 4, 'rgb(255 205 225 / 30%)')
            ].join(', '),
            size: 470,
            dx: 0.35,
            dy: 1
          },
          { image: blob(61, 31, 11, 6, 'rgb(255 160 200 / 25%)'), size: 730, dx: 0.25, dy: 1 }
        ]
      }
    case 'snow':
      return {
        seconds: 30,
        twinkle: false,
        layers: [
          {
            image: [
              dot(15, 20, 1.5, 'rgb(255 255 255 / 70%)'),
              dot(55, 70, 1, 'rgb(255 255 255 / 55%)'),
              dot(85, 40, 1.5, 'rgb(255 255 255 / 60%)')
            ].join(', '),
            size: 220,
            dx: 0.1,
            dy: 1
          },
          {
            image: [
              dot(35, 35, 2.5, 'rgb(255 255 255 / 50%)'),
              dot(80, 85, 2, 'rgb(255 255 255 / 45%)')
            ].join(', '),
            size: 380,
            dx: -0.15,
            dy: 1
          },
          { image: dot(50, 50, 3.5, 'rgb(255 255 255 / 35%)'), size: 600, dx: 0.2, dy: 1 }
        ]
      }
    case 'stars':
      return {
        seconds: 240,
        twinkle: true,
        layers: [
          {
            image: [
              dot(10, 15, 1, 'rgb(255 255 255 / 80%)'),
              dot(40, 65, 0.8, 'rgb(255 255 255 / 60%)'),
              dot(75, 30, 1.2, 'rgb(255 255 255 / 75%)'),
              dot(90, 85, 0.8, 'rgb(255 255 255 / 55%)')
            ].join(', '),
            size: 280,
            dx: 1,
            dy: 0
          },
          {
            image: [
              dot(25, 45, 1.5, ACCENT(70)),
              dot(65, 10, 1, 'rgb(255 255 255 / 70%)')
            ].join(', '),
            size: 460,
            dx: 1,
            dy: 0
          }
        ]
      }
    case 'fireflies':
      return {
        seconds: 50,
        twinkle: true,
        layers: [
          {
            image: [
              dot(20, 40, 2, 'rgb(230 255 140 / 75%)'),
              blob(20, 40, 16, 16, 'rgb(230 255 140 / 12%)')
            ].join(', '),
            size: 340,
            dx: 0.6,
            dy: -0.4
          },
          {
            image: [
              dot(70, 70, 2.5, 'rgb(255 230 120 / 65%)'),
              blob(70, 70, 20, 20, 'rgb(255 230 120 / 10%)')
            ].join(', '),
            size: 500,
            dx: -0.5,
            dy: -0.6
          }
        ]
      }
    case 'leaves':
      return {
        seconds: 36,
        twinkle: false,
        layers: [
          {
            image: [
              blob(18, 26, 8, 5, 'rgb(235 130 60 / 55%)'),
              blob(71, 12, 6, 3.5, 'rgb(225 110 50 / 45%)'),
              blob(44, 77, 7, 4, 'rgb(210 90 40 / 50%)'),
              blob(89, 61, 5, 3, 'rgb(240 160 70 / 40%)')
            ].join(', '),
            size: 330,
            dx: 0.6,
            dy: 1
          },
          {
            image: [
              blob(31, 52, 10, 6, 'rgb(240 180 70 / 40%)'),
              blob(82, 88, 8, 5, 'rgb(220 120 50 / 35%)')
            ].join(', '),
            size: 490,
            dx: 0.4,
            dy: 1
          },
          { image: blob(58, 35, 12, 7, 'rgb(200 90 40 / 28%)'), size: 750, dx: 0.3, dy: 1 }
        ]
      }
    default:
      return { seconds: 0, twinkle: false, layers: [] }
  }
}

/**
 * The page's animated wallpaper: one fixed layer (`html::after`) under everything, that takes no
 * click. Each tile drifts exactly one tile per loop, so the loop never jumps. `speed` is the
 * Customize motion speed in percent; motion off holds it still.
 */
export function wallpaperCss(kind: Wallpaper, speed = 100, still = false): string {
  const { layers, seconds, twinkle } = layersFor(kind)
  if (layers.length === 0) return ''
  const images = layers.map((l) => l.image).join(',\n    ')
  const sizes = layers.map((l) => `${l.size}px ${l.size}px`).join(', ')
  const from = layers.map(() => '0 0').join(', ')
  const to = layers
    .map((l) => `${Math.round(l.dx * l.size)}px ${Math.round(l.dy * l.size)}px`)
    .join(', ')
  const duration = Math.max(1, (seconds * 100) / Math.max(25, speed))
  const animation = still
    ? 'none'
    : `rs-wall ${duration.toFixed(1)}s linear infinite${twinkle ? `, rs-twinkle ${(duration / 20).toFixed(1)}s ease-in-out infinite alternate` : ''}`
  return `html::after {
  content: '';
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-image:
    ${images};
  background-size: ${sizes};
  background-repeat: repeat;
  animation: ${animation};
}
@keyframes rs-wall {
  from { background-position: ${from}; }
  to { background-position: ${to}; }
}
@keyframes rs-twinkle {
  from { opacity: 0.55; }
  to { opacity: 1; }
}`
}

/** The look for an hour of the day, when "Switch looks by time of day" is on. */
export function lookForHour(
  hour: number,
  dayStarts: number,
  nightStarts: number,
  dayLook: string,
  nightLook: string
): string {
  return hour >= dayStarts && hour < nightStarts ? dayLook : nightLook
}

export const POINTERS = ['system', 'dot', 'ring', 'moon'] as const

/** An SVG pointer as a CSS `cursor` value, in the accent given as `#rrggbb`. */
export function pointerCursor(kind: string, hex: string): string | null {
  const colour = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#b48cff'
  const svg = (body: string): string =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>${body}</svg>`)}") 12 12, auto`
  switch (kind) {
    case 'dot':
      return svg(
        `<circle cx='12' cy='12' r='7' fill='${colour}' opacity='0.25'/><circle cx='12' cy='12' r='3.5' fill='${colour}'/>`
      )
    case 'ring':
      return svg(
        `<circle cx='12' cy='12' r='8' fill='none' stroke='${colour}' stroke-width='2'/><circle cx='12' cy='12' r='1.5' fill='white'/>`
      )
    case 'moon':
      return svg(
        `<path d='M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z' fill='${colour}' stroke='white' stroke-width='1'/>`
      )
    default:
      return null
  }
}

/** The pointer over a whole document (SoundCloud's page or one of our views). */
export function pointerCss(kind: string, hex: string): string {
  const cursor = pointerCursor(kind, hex)
  return cursor ? `html, html * { cursor: ${cursor} !important; }` : ''
}

/**
 * Liquid glass for our own panels (`[data-rs-glass]`): light caught along the top and left edges,
 * a soft sheen across, and a faint bend of colour at the bottom.
 */
export const LIQUID_GLASS_CSS = `[data-rs-glass] {
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 34%),
    inset 1px 0 0 rgb(255 255 255 / 14%),
    inset 0 -1px 0 rgb(255 255 255 / 8%),
    inset 0 -14px 28px -18px rgb(var(--rz-accent-rgb, 180 140 255) / 45%),
    0 12px 40px rgb(0 0 0 / 35%) !important;
  background-image: linear-gradient(135deg, rgb(255 255 255 / 13%), transparent 38%, transparent 70%, rgb(255 255 255 / 6%)) !important;
}`

/** SoundCloud's play bar, in liquid glass. */
export const LIQUID_GLASS_PAGE_CSS = `.playControls__bg, .playControls__inner {
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 22%), inset 0 -10px 24px -16px rgb(var(--rz-accent-rgb, 180 140 255) / 40%) !important;
}`

/** ReSound's icon: each as a path in a 24-unit box, drawn filled. */
export const MARKS: Record<string, string> = {
  moon: 'M15 3a9 9 0 1 0 6 15.5A7.5 7.5 0 0 1 15 3z',
  crystal: 'M12 2l6 7-6 13-6-13 6-7zm0 0v20M6 9h12',
  flower:
    'M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM12 2c2 2.5 2 4.5 0 6.5C10 6.5 10 4.5 12 2zm0 20c-2-2.5-2-4.5 0-6.5 2 2 2 4 0 6.5zM2 12c2.5-2 4.5-2 6.5 0-2 2-4 2-6.5 0zm20 0c-2.5 2-4.5 2-6.5 0 2-2 4-2 6.5 0z',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9z',
  star: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z'
}

export function markPath(kind: string): string {
  return MARKS[kind] ?? MARKS.moon!
}
