// Liquid Light Live. Colored ink turning in dark water, lit from above like the oil-and-water
// light shows of the sixties: magenta, cyan, gold, and violet folding into each other, with a wet
// shine along the edges and a soft glow around the brightest parts. Three slow stirrers keep it
// moving by themselves. Every pointer drags the water along and leaves a ribbon of color behind
// it, and a press drops a bloom of ink that pushes the rest outward.
// This one remembers. Three buffers last between frames: "flow" and "level" hold which way the
// water is moving at each spot, and "dye" holds the ink. Each frame the water carries itself and the ink a little
// further, so a stir keeps turning long after the pointer has left. The picture only lights the
// ink: its slope gives the shine, and a blurred copy of it (the dye buffer's own mipmaps) the glow.
import { fract,
  composer, abs, buffer, clamp, cos, dt, exp, max, min, mix, picture, pointers, pow, shader, sin, size, sqrt, still, time, vec2, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// Under Reduce Motion the stirrers creep and the ink settles.
const pace = () => 1 - 0.85 * still

// Where stirrer n is at second t, in points: slow loops that never quite repeat.
const stirX = (n: number, t: number) =>
  size.x * (0.5 + 0.36 * sin(t * (0.21 + 0.037 * n) + n * 2.1) + 0.1 * sin(t * 0.53 + n * 4.7))
const stirY = (n: number, t: number) =>
  size.y * (0.5 + 0.32 * cos(t * (0.17 + 0.029 * n) + n * 1.3) + 0.12 * sin(t * 0.47 + n * 3.1))

// A color from a wheel that runs hot magenta, violet, electric blue and back: a cosine a lane.
const wheelR = (t: number) => 0.5 + 0.45 * cos(6.2832 * t)
const wheelG = (t: number) => 0.14 - 0.12 * cos(6.2832 * t)
const wheelB = (t: number) => 0.86 - 0.14 * cos(6.2832 * t)

const STIRRERS = 4

// The standing current: eddies of three sizes that drift through each other, so ink caught in
// them is stretched and folded into ribbons. Each size is two or three waves. A wave only pushes along its
// own crests, so it never bunches the ink up or pulls it apart, and the waves point every way:
// eddies on a square grid pull the ink into boxy, stepped shapes.
const current = (x: number, y: number, t: number): vec4 => {
  const w0 = cos(x * 0.0079102 + 0.0024469 * y + 0.11 * t + 0)
  const w1 = cos(x * -0.0081076 + 0.0060565 * y - 0.08 * t + 2.2)
  const w2 = cos(x * -0.0019393 - 0.0089933 * y + 0.09 * t + 4.4)
  const w3 = cos(x * 0.0117678 + 0.0183272 * y - 0.17 * t + 1.7)
  const w4 = cos(x * -0.0177896 - 0.0010402 * y + 0.13 * t + 0.6)
  const w5 = cos(x * 0.0092766 - 0.0174924 * y + 0.15 * t + 3.9)
  const w6 = cos(x * 0.0330412 + 0.0278302 * y + 0.23 * t + 4.1)
  const w7 = cos(x * -0.0429615 + 0.0203091 * y - 0.19 * t + 2.9)
  return vec4(
    -6.1423 * w0 - 12.4390 * w1 + 20.3176 * w2 - 11.6598 * w3 + 0.8089 * w4 + 12.2415 * w5 - 2.2777 * w6 - 1.5110 * w7,
    19.8563 * w0 - 16.6515 * w1 - 4.3813 * w2 + 7.4866 * w3 - 13.8328 * w4 + 6.4920 * w5 + 2.7041 * w6 - 3.1963 * w7,
    0,
    0,
  )
}

// Where each stirrer is and how fast it goes, worked out once a frame, not at every pixel.
const stirrer: Buffer = buffer({ size: [STIRRERS, 1], float: 32, filter: 'nearest' }, (p): vec4 => {
  const n = p.cell.x
  const now = time * pace()
  const x = stirX(n, now)
  const y = stirY(n, now)
  return vec4(x, y, (x - stirX(n, now - 0.1)) * 10 * pace(), (y - stirY(n, now - 0.1)) * 10 * pace())
})

// Which way the water moves, in points a second, before the push of the water around it is
// taken off: "level" below works that push out, and `moving` reads the two together.
const flow: Buffer = buffer({ scale: 0.25, float: 16, filter: 'linear' }, (p): vec4 => {
  const u = p.uv.x
  const v = p.uv.y
  // The water carries its own motion along: look back to where this water was a frame ago.
  const a = moving(u, v)
  const c = moving(u - (a.x * dt) / size.x, v - (a.y * dt) / size.y)
  const calm = exp(-0.22 * dt)
  let vx = c.x * calm
  let vy = c.y * calm

  // The stirrers pull the water along with them.
  for (let n = 0; n < STIRRERS; n++) {
    const s = stirrer.at(vec2(n, 0))
    const mx = s.z
    const my = s.w
    const dx = p.point.x - s.x
    const dy = p.point.y - s.y
    const near = exp(-(dx * dx + dy * dy) / 4200)
    vx = mix(vx, mx * 2.2, near * 0.4)
    vy = mix(vy, my * 2.2, near * 0.4)
  }

  // A pointer drags the water the way it moves; a press shoves it outward in a ring.
  for (const finger of pointers) {
    const dx = p.point.x - finger.at.x
    const dy = p.point.y - finger.at.y
    const d2 = dx * dx + dy * dy
    const near = exp(-d2 / 3600) * clamp(1 - finger.gone * 4, 0, 1)
    const mx = clamp((finger.at.x - finger.was.x) / max(dt, 0.004), -1400, 1400)
    const my = clamp((finger.at.y - finger.was.y) / max(dt, 0.004), -1400, 1400)
    vx = mix(vx, mx * 0.8, near * 0.6)
    vy = mix(vy, my * 0.8, near * 0.6)
    const burst = finger.down * clamp(1 - finger.age * 5, 0, 1) * exp(-d2 / 14000)
    const far = sqrt(d2) + 12
    vx += (burst * 2600 * dx) / far
    vy += (burst * 2600 * dy) / far
  }
  const fast = sqrt(vx * vx + vy * vy)
  const hold = min(1, 900 / max(fast, 1))
  // The standing current rides in the two spare lanes: it is smooth, so this coarse grid holds it.
  const tide = time * pace()
  const drift = current(p.point.x, p.point.y, tide)
  return vec4(vx * hold, vy * hold, pace() * drift.x, pace() * drift.y)
})

// Water can't pile up. Where the flow tries to bunch it, the water there pushes back, and that
// push is what turns a straight shove into a pair of whirls. This buffer is how hard each spot
// pushes: each of its eleven runs a frame evens it out with the four texels around, starting
// from last frame's answer.
const level: Buffer = buffer({ scale: 0.25, float: 16, filter: 'linear', repeat: 11 }, (p): vec4 => {
  const x = p.cell.x
  const y = p.cell.y
  const bunch = 0.5 * (flow.at(vec2(x + 1, y)).x - flow.at(vec2(x - 1, y)).x + flow.at(vec2(x, y + 1)).y - flow.at(vec2(x, y - 1)).y)
  const around = level.at(vec2(x - 1, y)).x + level.at(vec2(x + 1, y)).x + level.at(vec2(x, y - 1)).x + level.at(vec2(x, y + 1)).x
  return vec4((around - bunch) / 4, 0, 0, 1)
})

// The water's real motion at a spot: the flow, less the slope of the push. Then the current.
const moving = (u: number, v: number): vec4 => {
  const ex = 1 / flow.size.x
  const ey = 1 / flow.size.y
  const w = flow.sample(vec2(u, v))
  const slopeX = 0.5 * (level.sample(vec2(u + ex, v)).x - level.sample(vec2(u - ex, v)).x)
  const slopeY = 0.5 * (level.sample(vec2(u, v + ey)).x - level.sample(vec2(u, v - ey)).x)
  return vec4(w.x - slopeX, w.y - slopeY, w.z, w.w)
}

// The ink: red, green and blue, more than 1 where it is thick. The water carries it, it thins as
// it goes, and each stirrer and pointer bleeds its own color in.
const dye: Buffer = buffer({ scale: 0.5, float: 16, filter: 'mipmap' }, (p): vec4 => {
  const u = p.uv.x
  const v = p.uv.y
  const w = moving(u, v)
  const wx = w.x + w.z
  const wy = w.y + w.w
  const c = dye.sample(vec2(u - (wx * dt) / size.x, v - (wy * dt) / size.y), 0)
  const thin = exp(-0.07 * dt)
  let r = c.x * thin
  let g = c.y * thin
  let b = c.z * thin

  // The water starts empty, so ribbons of ink fade in over the first second or so.
  if (time < 3) {
    const bend = sin(p.point.x * 0.0052 + 1.9 * sin(p.point.y * 0.0043 + 0.7) + 1.3 * sin(p.point.x * 0.0021 - p.point.y * 0.0034))
    const ribbon = 0.75 * pow(0.5 + 0.5 * bend, 3) * 2 * exp(-2 * time) * dt
    const tint = 0.5 + 0.3 * sin(p.point.x * 0.0017 + p.point.y * 0.0026)
    r += ribbon * wheelR(tint)
    g += ribbon * wheelG(tint)
    b += ribbon * wheelB(tint)
  }

  for (let n = 0; n < STIRRERS; n++) {
    const s = stirrer.at(vec2(n, 0))
    const dx = p.point.x - s.x
    const dy = p.point.y - s.y
    const drop = exp(-(dx * dx + dy * dy) / 2600) * 1.7 * dt * pace()
    const hue = n * 0.14 + time * 0.012
    r += drop * wheelR(hue)
    g += drop * wheelG(hue)
    b += drop * wheelB(hue)
  }

  let i = 0
  for (const finger of pointers) {
    const dx = p.point.x - finger.at.x
    const dy = p.point.y - finger.at.y
    const d2 = dx * dx + dy * dy
    const moved = abs(finger.at.x - finger.was.x) + abs(finger.at.y - finger.was.y)
    const live = clamp(1 - finger.gone * 4, 0, 1)
    const trail = exp(-d2 / 900) * min(1, moved * 0.12) * 7 * dt * live
    const bloom = finger.down * clamp(1 - finger.age * 4, 0, 1) * exp(-d2 / 5200) * 16 * dt
    const hue = 0.5 + i * 0.27 + time * 0.07
    r += (trail + bloom) * wheelR(hue)
    g += (trail + bloom) * wheelG(hue)
    b += (trail + bloom) * wheelB(hue)
    i += 1
  }
  return vec4(min(r, 3), min(g, 3), min(b, 3), 1)
})

const weight = (r: number, g: number, b: number) => 0.4 * r + 0.25 * g + 0.35 * b

// Separable Gaussian blur on fine ink samples, with highlights compressed before filtering.
const horizontal: Buffer = buffer({ scale: 0.25, float: 16, filter: 'linear' }, (p): vec4 => {
  let rr=0
  let gg=0
  let bb=0
  let total=0
  for(let k=0;k<11;k++){
    const offset=k-5
    const kernel=exp(-offset*offset/8)
    const ink=dye.sample(vec2(p.uv.x+offset*6/size.x,p.uv.y),2)
    rr+=kernel*(1-exp(-1.65*ink.x))
    gg+=kernel*(1-exp(-1.65*ink.y))
    bb+=kernel*(1-exp(-1.65*ink.z))
    total+=kernel
  }
  return vec4(rr/total,gg/total,bb/total,1)
})
const frost: Buffer = buffer({ scale: 0.25, float: 16, filter: 'linear' }, (p): vec4 => {
  let rr=0
  let gg=0
  let bb=0
  let total=0
  for(let k=0;k<11;k++){
    const offset=k-5
    const kernel=exp(-offset*offset/8)
    const ink=horizontal.sample(vec2(p.uv.x,p.uv.y+offset*6/size.y))
    rr+=kernel*ink.x
    gg+=kernel*ink.y
    bb+=kernel*ink.z
    total+=kernel
  }
  return vec4(rr/total,gg/total,bb/total,1)
})
// The glow: the same ink, from two coarse levels of its own mipmaps. The graphics card's own
// enlarging leaves square corners in it, so this averages a few close reads instead. It has a layer
// of its own because Claude would draw a heavier picture less sharp to keep up.
const halo: Buffer = buffer({ scale: 0.125, float: 16, filter: 'linear' }, (p): vec4 => {
  let r = 0
  let g = 0
  let b = 0
  for (let n = 0; n < 4; n++) {
    const x = (n % 2) - 0.5
    const y = (n - (n % 2)) / 2 - 0.5
    const soft = dye.sample(vec2(p.uv.x + (x * 18) / size.x, p.uv.y + (y * 18) / size.y), 4)
    const wide = dye.sample(vec2(p.uv.x + (x * 72) / size.x, p.uv.y + (y * 72) / size.y), 6)
    r += 0.075 * soft.x + 0.05 * wide.x
    g += 0.075 * soft.y + 0.05 * wide.y
    b += 0.075 * soft.z + 0.05 * wide.z
  }
  return vec4(r, g, b, 1)
})
const pool = picture((p): vec4 => {
  const u = p.point.x / size.x
  const v = p.point.y / size.y
  // Reuse the fluid simulation's existing blurred levels for the glass.
  const active = composer.z > composer.x
  const middle = active ? (composer.x + composer.z) * 0.5 : 0.492
  const span = active ? (composer.z-composer.x) * 0.5 : 0.21
  const px = abs(u-middle)*size.x - span*size.x
  // Scale UI distances from the prompt width, independent of GPU render resolution.
  const unit = max(0.8,2*span*size.x/768)
  // The glass runs from the top of the window, down behind Token Optimizer's bar, and fades out
  // behind the message box, so neither end shows. Without the message box's place, assume a
  // one-line box at the foot of the window.
  const room = 8*unit
  const top = (active ? max(composer.y,composer.w)*size.y : 72) + room
  const low = active ? min(composer.y,composer.w)*size.y : 28
  // Soft edges. The message box's place reaches a shader a little late, so a crisp side trails
  // behind while a panel is resized. The glass is half strength 10 points outside the message
  // box, and fades over 110 points each way. Raise 10 to move it out. The curve has no corners, because the eye sees one as a line.
  const t = clamp(0.5-(px-10)/220,0,1)
  const side = t*t*t*(t*(6*t-15)+10)
  const foot = clamp((v*size.y-low)/max(top-low,40),0,1)
  const pane = side*foot*foot*(3-2*foot)
  let r = 0
  let g = 0
  let b = 0
  // The wet ink, only where the glass doesn't hide it.
  if (pane < 1) {
    // Four close reads around the spot, because the ink is stored at half the screen's size and one
    // read alone leaves steps along its edges.
    const e = 1.2
    const c0 = dye.sample(vec2(u - e / size.x, v - e / size.y), 0)
    const c1 = dye.sample(vec2(u + e / size.x, v - e / size.y), 0)
    const c2 = dye.sample(vec2(u - e / size.x, v + e / size.y), 0)
    const c3 = dye.sample(vec2(u + e / size.x, v + e / size.y), 0)
    const cr = 0.25 * (c0.x + c1.x + c2.x + c3.x)
    const cg = 0.25 * (c0.y + c1.y + c2.y + c3.y)
    const cb = 0.25 * (c0.z + c1.z + c2.z + c3.z)
    const around = halo.sample(vec2(u, v))
    // The shine: thick ink stands a little proud of the water, and a lamp up and to the left
    // catches the slopes that face it.
    const h0 = weight(c0.x, c0.y, c0.z)
    const h1 = weight(c1.x, c1.y, c1.z)
    const h2 = weight(c2.x, c2.y, c2.z)
    const h3 = weight(c3.x, c3.y, c3.z)
    const slopeX = (h1 + h3 - h0 - h2) * 5.6
    const slopeY = (h2 + h3 - h0 - h1) * 5.6
    const flat = 1 / sqrt(slopeX * slopeX + slopeY * slopeY + 1)
    const lit = clamp((0.42 * slopeX - 0.5 * slopeY + 0.76) * flat, 0, 1)
    const gloss = pow(clamp((0.3 * slopeX - 0.36 * slopeY + 0.9) * flat, 0, 1), 28) * min(1, (h0 + h1 + h2 + h3) * 0.55)

    const shade = 0.42 + 0.78 * lit
    r = cr * shade + around.x + 0.42 * gloss
    g = cg * shade + around.y + 0.42 * gloss
    b = cb * shade + around.z + 0.46 * gloss
    // Film: thick ink rolls off toward white instead of clipping, and the corners fall away.
    r = 1 - exp(-1.25 * r)
    g = 1 - exp(-1.25 * g)
    b = 1 - exp(-1.25 * b)
  }
  const ax = u - 0.5
  const ay = v - 0.5
  const edge = clamp(1.08 - 0.75 * (ax * ax + ay * ay), 0, 1)
  if (pane > 0) {
    const glassInk = frost.sample(vec2(u,v))
    r = mix(r,0.104+0.91*glassInk.x,pane)
    g = mix(g,0.104+0.91*glassInk.y,pane)
    b = mix(b,0.104+0.91*glassInk.z,pane)
  }
  // Deep purple water in place of black, outside the reading panel.
  const lift = 1 - pane
  // Ink brightness, on the water and through the glass: 1 is the original.
  const glow = 0.56
  // Grain too fine to see, less than one step of screen brightness, breaks up stripes in the fades.
  const grain = (fract(52.9829 * fract(0.0671106 * p.point.x + 0.0058372 * p.point.y)) - 0.5) / 255
  // The glass's own shade, for readable text. Claude can add one itself (the theme's glass opacity),
  // but its sides fade on a line of their own, which shows as a dark outline around the chat.
  const shade = 0.5 * pane
  return vec4(
    mix((0.012 + 0.078 * lift + glow * r) * edge, 0.11, shade) + grain,
    mix((0.01 + 0.03 * lift + glow * g) * edge, 0.051, shade) + grain,
    mix((0.032 + 0.138 * lift + glow * b) * edge, 0.2, shade) + grain,
    1,
  )
})

export default shader({ fps: 30, passes: [stirrer, flow, level, dye, horizontal, frost, halo, pool] })
