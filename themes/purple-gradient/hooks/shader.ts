// One slow purple gradient, one pass, 30 frames a second.
import { picture, shader, sin, time, vec4 } from 'claude-code/shader'

const plain = picture((p): vec4 => {
  const wave = 0.5 + 0.5 * sin(p.uv.x * 4 + p.uv.y * 2 + time * 0.4)
  return vec4(0.09 + 0.1 * wave, 0.04 + 0.02 * wave, 0.17 + 0.16 * wave, 1)
})

export default shader({ fps: 30, passes: [plain] })
