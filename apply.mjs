// Adds a frosted glass panel behind the chat to a copy of a Claude Code desktop theme.
// Usage: node apply.mjs THEME_FOLDER NEW_FOLDER [--liquid] [--purple]
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { purpleHook, purpleInk, purplePicture, purpleReturn } from './purple.mjs'

const FLAGS = ['--liquid', '--purple']
const IMPORTS = 'abs buffer clamp composer exp max min mix picture shader size sqrt values vec2 vec4'.split(' ')

// What the glass blurs: the background at half size, drawn only near the panel.
const LIVE_SOURCE = `const glassSource: Buffer = buffer({ scale: 0.5, filter: 'mipmap' }, (p): vec4 => {
  if (glassEdge(p.uv.x, p.uv.y) > 104) return vec4(0, 0, 0, 1)
  return glassBackdrop(p)
})
const glassTap = (u: number, v: number): vec4 => glassSource.sample(vec2(u, v), 1)`
const PLAIN_FINISH = 'return vec4(r, g, b, 1)'

// Liquid Light already keeps its ink in a buffer, so its glass blurs that instead.
const LIQUID_SOURCE = `const glassTap = (u: number, v: number): vec4 => {
  const ink = dye.sample(vec2(u, v), 2)
  return vec4(1 - exp(-1.65 * ink.x), 1 - exp(-1.65 * ink.y), 1 - exp(-1.65 * ink.z), 1)
}`
const LIQUID_RETURN = 'return vec4((0.012 + r) * edge, (0.01 + g) * edge, (0.032 + b) * edge, 1)'
const LIQUID_EDGE = 'const edge = clamp(1.08 - 0.75 * ((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)), 0, 1)\n  '

const [source, destination, ...flags] = process.argv.slice(2)
check(
  source && destination && flags.every((flag, i) => FLAGS.includes(flag) && flags.indexOf(flag) === i),
  `Usage: node apply.mjs THEME_FOLDER NEW_FOLDER ${FLAGS.map(flag => `[${flag}]`).join(' ')}`,
)
const from = resolve(source)
const to = resolve(destination)
check(!existsSync(to) && !to.startsWith(from + sep), 'Choose a new folder outside the theme')

const manifest = JSON.parse(readText(join(from, '.claude-plugin/plugin.json')))
const name = manifest.name + '-glass'
check(/^[a-z0-9-]+$/.test(name) && !manifest.name.endsWith('-glass'), 'Expected an original theme, without glass')

let hook = readText(join(from, 'hooks/register.tsx'))
check(/component:\s*['"]Backdrop['"]/.test(hook), 'This theme only changes colors, so it has no background to frost')

const isLiquid = flags.includes('--liquid')
const isPurple = flags.includes('--purple')
if (isPurple) hook = purpleHook(hook, check)

// A live theme draws its background with a shader. A plain one is an animated picture.
const isLive = existsSync(join(from, 'hooks/shader.ts'))
check(isLive || !isLiquid, '--liquid is for Liquid Light Live')
const changed = isLive
  ? { shader: glassOverShader(readText(join(from, 'hooks/shader.ts'))), hook: connectLive(hook) }
  : { shader: glassOverPicture(), hook: connectPlain(hook) }

const folders = ['hooks', '.claude-plugin', 'types'].filter(folder => existsSync(join(from, folder)))
for (const folder of folders) checkFiles(join(from, folder))
mkdirSync(to)
for (const folder of folders) cpSync(join(from, folder), join(to, folder), { recursive: true })
writeFileSync(join(to, 'hooks/shader.ts'), changed.shader)
writeFileSync(join(to, 'hooks/register.tsx'), changed.hook)
if (isLiquid && isPurple) {
  const picture = join(to, 'hooks/scene.js')
  writeFileSync(picture, purplePicture(readText(picture)))
}
if (folders.includes('types')) renameData(join(to, 'types/index.d.ts'))
writeFileSync(join(to, '.claude-plugin/plugin.json'), JSON.stringify({ ...manifest, name }, null, 2) + '\n')
console.log(`Created ${name} in ${to}\nNext, check it: claude plugin validate "${to}"`)

// ---- The shader: what the graphics card draws ----

function glassOverShader(shader) {
  check(!/\bcomposer\b/.test(withoutComments(shader)), 'This theme already follows the message box')
  const picture = /const (\w+) = picture\(\(?p\)?(?:: vec4)? => \{/
  const pictureName = shader.match(picture)?.[1]
  const passes = shader.match(/passes: \[([^\]]*)\]/)?.[1].split(',').map(pass => pass.trim()).filter(Boolean)
  check(pictureName && passes?.at(-1) === pictureName && shader.match(/\bpicture\(/g).length === 1, 'Expected one picture, drawn last')

  // The theme's picture becomes a function, so it can be drawn only where it shows.
  const start = shader.search(picture)
  const end = shader.indexOf('\n})', start)
  const exportAt = shader.indexOf('export default shader(')
  check(end > start && exportAt > end, 'Expected the shader export after the picture')
  let before = shader.slice(0, start)
  let body = shader.slice(start, end).replace(picture, 'const glassBackdrop = (p: Pixel): vec4 => {')
  const after = shader.slice(end + '\n})'.length, exportAt)

  if (isLiquid) {
    check(pictureName === 'pool' && passes.includes('dye') && body.includes(LIQUID_RETURN), 'Unsupported Liquid Light revision')
    if (isPurple) {
      before = purpleInk(before, check)
      body = body.replace(LIQUID_RETURN, purpleReturn(false))
    }
  }
  const finish = !isLiquid ? PLAIN_FINISH : LIQUID_EDGE + (isPurple ? purpleReturn(true) : LIQUID_RETURN)

  // A theme has one list of values, so join it if there is one.
  const list = /const (\w+) = values\(\{/
  const listName = before.match(list)?.[1] ?? 'glassPanel'
  const values = before.match(list) ? '' : 'const glassPanel = values({ glassOpen: [0, 1] })\n'

  passes.splice(-1, 0, ...(isLiquid ? [] : ['glassSource']), 'glassAcross', 'glassFrost')
  return addImports(before.replace(list, match => match + ' glassOpen: [0, 1],'))
    + body + '\n}\n' + after.trimEnd() + '\n\n' + values
    + glass(listName + '.glassOpen', isLiquid ? LIQUID_SOURCE : LIVE_SOURCE, finish)
    + template('picture-live').replace('GLASS_PICTURE', pictureName)
    + shader.slice(exportAt).replace(/passes: \[[^\]]*\]/, `passes: [${passes.join(', ')}]`)
}

function glassOverPicture() {
  return `import { ${[...IMPORTS, 'scene'].join(', ')} } from 'claude-code/shader'\n`
    + "import type { Buffer } from 'claude-code/shader'\n\n"
    + 'const glassPanel = values({ glassOpen: [0, 1] })\n'
    + glass('glassPanel.glassOpen', LIVE_SOURCE.replace('glassBackdrop(p)', 'scene.sample(p.uv)'), PLAIN_FINISH)
    + template('picture-plain')
}

function glass(open, source, finish) {
  return template('glass').replace('GLASS_OPEN', open).replace('GLASS_SOURCE', source).replace('GLASS_FINISH', finish)
}

function addImports(shader) {
  const named = /import \{([^}]+)\} from 'claude-code\/shader'/
  check(named.test(shader), 'Expected named shader imports')
  const types = shader.match(/import type \{([^}]+)\} from 'claude-code\/shader'\n/)
  const kinds = new Set([...(types?.[1].split(',').map(kind => kind.trim()).filter(Boolean) ?? []), 'Buffer', 'Pixel'])
  return shader.replace(types?.[0] ?? '', '').replace(named, (_, names) => {
    const all = new Set([...names.split(',').map(item => item.trim()).filter(Boolean), ...IMPORTS])
    return `import { ${[...all].join(', ')} } from 'claude-code/shader'\nimport type { ${[...kinds].join(', ')} } from 'claude-code/shader'`
  })
}

// ---- The hook: what connects the shader to Claude ----

function connectLive(hook) {
  const element = /<Shader module="\.\/shader\.ts"(?: values=\{(\w+\(\))\})?>/
  check(element.test(hook), 'Unsupported Backdrop registration')
  return connect(hook, element, (_, values) =>
    `<Shader module="./shader.ts" values={{ ${values ? `...${values}, ` : ''}glassOpen: panel?.sheetOpen ? 1 : 0 }}>`)
    .replace(/(const \{ Shader \} = \$\.ui\.resolve\(e\))[^\n]*/, '$1')
}

function connectPlain(hook) {
  return connect(hook, /return (<Svg [^\n]*\/>)/, (_, svg) => [
    'const { Shader } = $.ui.resolve(e)',
    `const picture = ${svg}`,
    '',
    '// Without shaders, the theme shows as it always did, with no glass.',
    'return Shader === undefined ? picture : <Shader module="./shader.ts" values={{ glassOpen: panel?.sheetOpen ? 1 : 0 }}>{picture}</Shader>',
  ].join('\n    '))
}

function connect(hook, target, replacement) {
  const handler = /(component: 'Backdrop' \}, )(?:async )?\(\$, e, next\) => \{/
  const resolved = /\n( *)const \{ Svg \} = \$\.ui\.resolve\(e\)/
  check(handler.test(hook) && resolved.test(hook) && target.test(hook), 'Unsupported Backdrop registration')
  return template('token-panel') + hook
    .replace(handler, '$1async ($, e, next) => {')
    .replace(resolved, (match, indent) => `${match}\n${indent}const panel = await glassRead($, tokenPanel).catch(() => null)`)
    .replace(target, replacement)
    .replace(/const SCENE_NAME = '[^']+'/, `const SCENE_NAME = '${name}'`)
    .replaceAll(`plugin: '${manifest.name}'`, `plugin: '${name}'`)
}

// Some themes save data under their own name, so the copy needs its new name there too.
function renameData(path) {
  writeFileSync(path, readText(path).replaceAll(`'${manifest.name}'`, `'${name}'`))
}

// ---- Small helpers ----

function check(ok, message) {
  if (ok) return
  console.error('Error: ' + message)
  process.exit(1)
}
function readText(path) {
  check(existsSync(path), 'Missing file: ' + path)
  return readFileSync(path, 'utf8').replaceAll('\r', '')
}
function template(file) {
  return readText(join(import.meta.dirname, 'templates', file + '.ts.txt'))
}
function withoutComments(code) {
  return code.replace(/\/\/.*/g, '')
}
function checkFiles(folder) {
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    check(item.isDirectory() || item.isFile(), 'Only regular files and folders are supported')
    if (item.isDirectory()) checkFiles(join(folder, item.name))
  }
}
