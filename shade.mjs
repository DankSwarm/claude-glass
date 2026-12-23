// Moves the shade behind the chat's text out of Claude and into the glass.
// Claude draws its own see-through layer behind the chat, from the theme's glass tint and opacity.
// Its sides fade on a line of their own, which shows as an outline around the chat.

const LAYER = /(\bglass:\s*\{[^{}]*?\btint:\s*'#)([0-9a-f]{6})('[^{}]*?\bopacity:\s*)([\d.]+)/i

// The theme's shade, and its hook with Claude's layer turned off.
export function takeShade(hook) {
  const [, , tint, , opacity] = hook.match(LAYER) ?? []
  if (tint === undefined) return { hook, shade: { tint: '000000', opacity: 0 } }
  return { hook: hook.replace(LAYER, '$1$2$30'), shade: { tint, opacity: Number(opacity) } }
}

// The same shade for the glass to add itself.
export function shadeGlass(glass, { tint, opacity }) {
  const lanes = [0, 2, 4].map(at => +(parseInt(tint.slice(at, at + 2), 16) / 255).toFixed(3))
  return glass.replace('GLASS_SHADE', opacity).replace('GLASS_TINT', lanes.join(', '))
}

// The simple picture shows when the live background can't play, with no glass over it, so it needs
// the shade too. A plain theme's picture is also what the glass blurs, so there it is only shaded
// under Reduce Motion.
export function shadePicture(scene, { tint, opacity }, isLive) {
  if (opacity === 0) return scene
  const rect = `<rect width="100%" height="100%" fill="#${tint}"`
  const cover = isLive
    ? `${rect} opacity="${opacity}"/>`
    : `<style>.glass-shade{opacity:0}@media (prefers-reduced-motion:reduce){.glass-shade{opacity:${opacity}}}</style>${rect} class="glass-shade"/>`
  return scene.replace(/<\/svg>(?="\s*;?\s*$)/, () => JSON.stringify(cover).slice(1, -1) + '</svg>')
}
