// The --purple look. Change the values at the top, then build a fresh copy.

// App colors, darkest to lightest. The text must stay easy to read on the surfaces.
const PALETTE = `makeColors({
  label: 'Neon Purple Glass',
  only: 'dark',
  roles: { accent: '#b026ff', danger: '#ff3b6b', success: '#2de2a6', warning: '#ffb02e', pro: '#e05cff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#1c0d33',
        'surface-1': '#211139',
        'surface-2': '#261541',
        'surface-3': '#2b1949',
        'text-primary': '#f8f0ff',
        'text-secondary': '#dcc8f0',
        'text-muted': '#c4aee0',
      },
    },
  },
})`
const GLASS_TINT = '#1c0d33'

// Liquid Light only. How bright the ink is: 1 is the original.
const INK_BRIGHTNESS = 0.56
// The water behind the ink: red, green and blue, 0 to 1.
const WATER = [0.09, 0.04, 0.17]
// The ink drifts between hot magenta, violet and electric blue.
const INK = `// A color from a wheel that runs hot magenta, violet, electric blue and back: a cosine a lane.
const wheelR = (t: number) => 0.5 + 0.45 * cos(6.2832 * t)
const wheelG = (t: number) => 0.14 - 0.12 * cos(6.2832 * t)
const wheelB = (t: number) => 0.86 - 0.14 * cos(6.2832 * t)
`

// Small changes to the liquid itself: what to find, and what to put there.
const INK_CHANGES = [
  // The shine follows the ink's thickness, so weigh it for ink with little green.
  ['0.3 * r + 0.55 * g + 0.15 * b', '0.4 * r + 0.25 * g + 0.35 * b'],
  // The water starts empty and fills slowly, so ribbons of ink fade in over the first second.
  ['  let b = c.z * thin\n', `  let b = c.z * thin
  if (time < 3) {
    const bend = sin(p.point.x * 0.0052 + 1.9 * sin(p.point.y * 0.0043 + 0.7) + 1.3 * sin(p.point.x * 0.0021 - p.point.y * 0.0034))
    const ribbon = 0.75 * pow(0.5 + 0.5 * bend, 3) * 2 * exp(-2 * time) * dt
    const tint = 0.5 + 0.3 * sin(p.point.x * 0.0017 + p.point.y * 0.0026)
    r += ribbon * wheelR(tint)
    g += ribbon * wheelG(tint)
    b += ribbon * wheelB(tint)
  }
`],
]

export function purpleHook(hook, check) {
  const palette = /\bmakeColors\(\{\n[\s\S]*?\n\}\)/g
  check(hook.match(palette)?.length === 1, 'Expected one makeColors palette')
  return hook
    .replace(palette, () => PALETTE)
    .replace(/(\btint:\s*)'[^']*'/g, `$1'${GLASS_TINT}'`)
    .replace(/(\boverrideColorScheme:\s*)'light'/g, "$1'dark'")
}

export function purpleInk(shader, check) {
  const wheel = /\/\/ A color from a wheel[^\n]*\n(?:const wheel[RGB] = [^\n]*\n){3}/
  check(wheel.test(shader), 'Unsupported Liquid Light revision')
  let changed = shader.replace(wheel, () => INK)
  for (const [from, to] of INK_CHANGES) {
    check(changed.split(from).length === 2, 'Unsupported Liquid Light revision')
    changed = changed.replace(from, () => to)
  }
  return changed
}

// The last line of the liquid's picture. Behind the glass the water stays dark, so text is clear.
export function purpleReturn(isGlass) {
  const [r, g, b] = isGlass ? [0.012, 0.01, 0.032] : WATER
  return `return vec4((${r} + ${INK_BRIGHTNESS} * r) * edge, (${g} + ${INK_BRIGHTNESS} * g) * edge, (${b} + ${INK_BRIGHTNESS} * b) * edge, 1)`
}

// The picture that shows until the liquid starts: only the water, so the ink fades in from nothing.
// It gets darker toward the corners by the same amounts as the liquid's own picture.
export function purplePicture(scene) {
  const stops = [[0, 1], [0.46, 1], [0.75, 0.87], [1, 0.705]].map(([offset, light]) =>
    `<stop offset="${offset}" stop-color="rgb(${WATER.map(lane => Math.round(lane * light * 255)).join(',')})"/>`)
  const water = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="none"><defs>'
    + `<radialGradient id="water" r=".7071">${stops.join('')}</radialGradient></defs>`
    + '<rect width="1600" height="1000" fill="url(#water)"/></svg>'
  return scene.replace(/(SCENE = )"(?:[^"\\]|\\.)*"/, (_, start) => start + JSON.stringify(water))
}
