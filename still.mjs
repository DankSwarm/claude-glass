// Stops the simple picture behind a live theme from moving.
// Claude redraws a moving picture on every second screen refresh, even while the live background
// covers it. On a 239 Hz screen that took 11 of Liquid Light's 13% of the graphics card.

export function stillPicture(scene) {
  // Layers that take turns, such as the frames of a flame, start hidden. Keep those hidden.
  const hidden = new Set([...scene.matchAll(/@keyframes ([\w-]+)\{[^{}]*\{opacity:0[;}]/g)].map(match => match[1]))
  const stop = (rule, open, styles, close) => {
    const hides = !/(^|;)\s*opacity:/.test(styles) && [...styles.matchAll(/animation:([\w-]+)/g)].some(match => hidden.has(match[1]))
    const kept = styles.split(';').filter(style => style.trim() && !/^\s*animation/.test(style))
    if (hides) kept.push('opacity:0')
    return kept.length ? open + kept.join(';') + close : ''
  }
  return scene
    .replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '')
    // What a theme does under Reduce Motion is its own still version, so make that permanent.
    .replace(/@media \(prefers-reduced-motion:\s*reduce\)\{((?:[^{}]*\{[^{}]*\})*)\}/g, '$1')
    .replace(/([^{}<>]+\{)([^{}<>]*\banimation[^{}<>]*)(\})/g, stop)
    .replace(/( style=\\")([^"\\]*\banimation[^"\\]*)(\\")/g, stop)
    .replace(/<style><\/style>/g, '')
}
