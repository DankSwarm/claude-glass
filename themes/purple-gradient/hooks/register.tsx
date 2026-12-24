import type { ElementConstructor, EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE } from './scene.js'

const SCENE_NAME = 'purple-gradient-1'

const { theme, problems } = makeColors({
  label: 'Purple Gradient',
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
})

// On Windows the backdrop shows only with Settings > Personalization > Colors > Transparency
// effects on (anthropics/claude-code#109853). No blur on the glass: blurring a moving backdrop
// costs CPU on every change underneath.
const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#1c0d33', opacity: 0.5 } },
}

// The theme's sound. It is numbers, never a recording: the desktop app makes it from these layers
// of tones and noise once the person turns theme sound on with the speaker in the title bar.
// Typed off ThemeSetArgs, so the numbers are checked wherever this Claude Code knows sound.
type Sound = ThemeSetArgs extends { sound?: infer Known } ? NonNullable<Known> : object
const SOUND: Sound = { ambience: { reverb: 0.75, layers: [{ wave: 'pink', drone: true, gain: 0.14, filter: { type: 'bandpass', hz: 140, to: 360 }, tremolo: { hz: 0.05, depth: 0.5 } }, { wave: 'sine', drone: true, notes: ['C2'], gain: 0.07 }, { wave: 'sine', notes: ['G4', 'C5', 'D5', 'E5', 'G5', 'B5'], scatter: 0.035, attack: 0.4, release: 3.5, gain: 0.07 }] }, cues: { click: { reverb: 0.6, layers: [{ wave: 'sine', notes: ['E5', 'G5', 'B5'], glide: -2, attack: 0.004, release: 0.7, gain: 0.17 }, { wave: 'pink', attack: 0.004, release: 0.18, gain: 0.08, filter: { type: 'bandpass', hz: 700 } }] }, send: { reverb: 0.5, layers: [{ wave: 'sine', notes: ['C5', 'G5', 'D6'], step: 0.08, attack: 0.004, release: 0.6, gain: 0.15 }] }, done: { reverb: 0.8, layers: [{ wave: 'sine', notes: ['C5', 'E5', 'G5', 'B5'], step: 0.14, attack: 0.01, release: 2, gain: 0.14 }] }, ask: { reverb: 0.6, layers: [{ wave: 'sine', notes: ['G5', 'D6'], step: 0.2, attack: 0.004, release: 0.9, gain: 0.16 }] }, error: { reverb: 0.4, layers: [{ wave: 'sine', notes: ['C3'], glide: -5, attack: 0.01, release: 0.6, gain: 0.28 }] } } }
// Set once a Claude Code from before theme sound has refused it.
let isSoundRefused = false

// The theme stands for the session; re-send it when a client attaches so one that joined late gets it.
async function applyLook($: EngineInterface): Promise<void> {
  let set: Awaited<ReturnType<EngineInterface['theme']['set']>> | undefined
  if (!isSoundRefused) {
    try {
      set = await $.theme.set({ ...LOOK, sound: SOUND } as ThemeSetArgs)
    } catch {
      isSoundRefused = true
    }
  }
  set ??= await $.theme.set(LOOK)

  // A theme that only waits for a window to attach has a requestId. That is normal at startup, so
  // it shows no message; any other reason is a real problem and does.
  const isWaiting = !set.isDrawn && set.requestId !== undefined

  $.ui.status(set.isDrawn || isWaiting ? undefined : set.reason)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await applyLook($)

    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    await applyLook($)

    return result
  })

  // Drawn once, as a plain image (cheaper than isInteractive's frame); the scene's own CSS moves it.
  // Never redraw it on a timer: each redraw blanks the backdrop and slows the app.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== $.plugin.name || e.props.scene !== SCENE_NAME) {
      return next(e)
    }
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const still = <Svg source={SCENE} alt="Glossy ribbons of green, cyan, violet, and magenta ink swirling and folding into each other in dark water" />
    // A shader (./shader.ts) draws the scene live on the GPU and answers the pointer. A Claude Code
    // from before shaders gives no Shader, and the Svg is then the whole scene; the app also falls
    // back to it under Reduce Motion or on a weak GPU, so it is a finished picture by itself.
    // The engine finds the file by reading this source: the element must be named Shader and the
    // path written out as a string.
    const { Shader } = $.ui.resolve(e)

    return Shader === undefined ? still : <Shader module="./shader.ts">{still}</Shader>
  })
}













