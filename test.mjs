// Run with: node --test
// Builds glass onto tiny made-up themes and checks the result. Needs nothing installed.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const work = mkdtempSync(join(tmpdir(), 'claude-glass-'))
after(() => rmSync(work, { recursive: true, force: true }))

const LIVE = 'return Shader === undefined ? still : <Shader module="./shader.ts">{still}</Shader>'
const hookWith = body => `const SCENE_NAME = 'demo'
export const register = on => {
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const { Svg } = $.ui.resolve(e)
    ${body}
  })
}
`
const SHADER = `import { picture, shader, vec4 } from 'claude-code/shader'
const sky = picture(p => {
  return vec4(p.uv.x, 0, 0, 1)
})

export default shader({ fps: 30, passes: [sky] })
`
let count = 0
function build({ hook, shader, scene, flags = [] }) {
  const from = join(work, `theme-${++count}`)
  const to = from + '-out'
  mkdirSync(join(from, 'hooks'), { recursive: true })
  mkdirSync(join(from, '.claude-plugin'))
  writeFileSync(join(from, '.claude-plugin/plugin.json'), '{"name":"demo","version":"1.0.0"}')
  writeFileSync(join(from, 'hooks/register.tsx'), hook)
  if (shader) writeFileSync(join(from, 'hooks/shader.ts'), shader)
  if (scene) writeFileSync(join(from, 'hooks/scene.js'), scene)
  const run = spawnSync(process.execPath, [join(import.meta.dirname, 'apply.mjs'), from, to, ...flags], { encoding: 'utf8' })
  const read = file => readFileSync(join(to, file), 'utf8')
  return { ...run, to, read }
}
const live = hookWith(`const still = <Svg source={SCENE} alt="x" />\n    const { Shader } = $.ui.resolve(e)\n    ${LIVE}`)

test('live theme: glass joins the theme shader', () => {
  const result = build({ hook: live, shader: SHADER })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/shader.ts'), /passes: \[glassSource, glassAcross, glassFrost, sky\]/)
  assert.doesNotMatch(result.read('hooks/shader.ts'), /GLASS_/)
  assert.match(result.read('hooks/register.tsx'), /SCENE_NAME = 'demo-glass'/)
  assert.equal(JSON.parse(result.read('.claude-plugin/plugin.json')).name, 'demo-glass')
})

test('live theme with its own values keeps them', () => {
  const result = build({
    hook: live.replace('<Shader module="./shader.ts">', '<Shader module="./shader.ts" values={hands()}>'),
    shader: SHADER.replace('const sky', 'const clock = values({ hour: [0, 1] })\nconst sky'),
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/shader.ts'), /values\(\{ hour: \[0, 1\] \}\)/)
  assert.match(result.read('hooks/register.tsx'), /values=\{hands\(\)\}/)
})

test('plain animated theme gets a shader of its own', () => {
  const result = build({ hook: hookWith('return <Svg source={SCENE} alt="x" />') })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/shader.ts'), /scene\.sample/)
  assert.match(result.read('hooks/register.tsx'), /\{picture\}<\/Shader>/)
})

const MOVING = 'export const SCENE = ' + JSON.stringify('<svg><style>@keyframes a{0%{opacity:1}50%{opacity:0}}@keyframes b{0%,50%{opacity:0}51%{opacity:1}}'
  + '.c{fill:red;animation:a 1s infinite}@media (prefers-reduced-motion:reduce){*{animation:none!important}.d{display:none}}</style>'
  + '<g style="animation:a 1s infinite"/><g style="animation:b 1s infinite"/><g style="opacity:1;animation:b 1s infinite"/></svg>') + '\n'

test('the picture behind a live theme is made still', () => {
  const result = build({ hook: live, shader: SHADER, scene: MOVING })
  assert.equal(result.status, 0, result.stderr)
  const still = '<svg><style>.c{fill:red}.d{display:none}</style><g/><g style="opacity:0"/><g style="opacity:1"/></svg>'
  assert.equal(result.read('hooks/scene.js'), 'export const SCENE = ' + JSON.stringify(still) + '\n')
})

test('the picture of a plain animated theme keeps moving', () => {
  const result = build({ hook: hookWith('return <Svg source={SCENE} alt="x" />'), scene: MOVING })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.read('hooks/scene.js'), MOVING)
})

const LAYER = "const look = { glass: { blur: 0, tint: '#ff0033', opacity: 0.4 } }\n"

test("Claude's layer behind the chat moves into the glass", () => {
  const result = build({ hook: LAYER + live, shader: SHADER, scene: MOVING })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/register.tsx'), /tint: '#ff0033', opacity: 0 \}/)
  assert.match(result.read('hooks/shader.ts'), /const shade = 0\.4\n  const tint = vec4\(1, 0, 0\.2, 1\)/)
  assert.match(result.read('hooks/scene.js'), /fill=\\"#ff0033\\" opacity=\\"0\.4\\"\/><\/svg>"\n$/)
})

test('the glass loads every shader function it uses', () => {
  const themes = [{ hook: live, shader: SHADER }, { hook: hookWith('return <Svg source={SCENE} alt="x" />') }]
  for (const theme of themes) {
    const code = build(theme).read('hooks/shader.ts').replace(/\/\/.*/g, '')
    const loaded = new Set(code.match(/import \{([^}]+)\} from/)[1].split(',').map(name => name.trim()))
    const made = new Set([...code.matchAll(/const (\w+)/g)].map(match => match[1]))
    const used = [...code.matchAll(/(?<![.\w])([a-z]\w*)\(/g)].map(match => match[1])
    const missing = used.filter(name => !loaded.has(name) && !made.has(name) && !['for', 'if'].includes(name))
    assert.deepEqual([...new Set(missing)], [])
  }
})

test('a plain theme is only shaded under Reduce Motion', () => {
  const result = build({ hook: LAYER + hookWith('return <Svg source={SCENE} alt="x" />'), scene: MOVING })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/scene.js'), /\.glass-shade\{opacity:0\}@media \(prefers-reduced-motion:reduce\)\{\.glass-shade\{opacity:0\.4\}\}/)
})

test('a theme with no background is refused, and nothing is written', () => {
  const result = build({ hook: 'export const register = on => {}' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /only changes colors/)
  assert.equal(existsSync(result.to), false)
})

test('--purple swaps the app colors', () => {
  const colors = "const { theme } = makeColors({\n  label: 'Demo',\n})\nconst glass = { tint: '#000000' }\n"
  const result = build({ hook: colors + live, shader: SHADER, flags: ['--purple'] })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.read('hooks/register.tsx'), /Neon Purple Glass/)
  assert.doesNotMatch(result.read('hooks/register.tsx'), /'Demo'|#000000/)
})

test('an unknown option is refused', () => {
  const result = build({ hook: live, shader: SHADER, flags: ['--nope'] })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Usage/)
})
