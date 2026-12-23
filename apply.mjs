import { readFileSync, writeFileSync, existsSync, cpSync, mkdirSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const [source, destination, ...flags] = process.argv.slice(2)
function check(ok, message) { if (!ok) throw new Error(message) }
check(source && destination && flags.every((flag, i) => ['--liquid', '--purple'].includes(flag) && flags.indexOf(flag) === i), 'Usage: node apply.mjs SOURCE NEW_FOLDER [--liquid] [--purple]')
const src = resolve(source), dst = resolve(destination)
check(!existsSync(dst) && !dst.startsWith(src + (process.platform === 'win32' ? '\\' : '/')), 'Choose a new folder outside the source')
const read = path => readFileSync(path, 'utf8').replaceAll('\r','')
const part = name => read(new URL('./'+name+'.ts.txt', import.meta.url)).trimEnd()
const manifest = JSON.parse(read(join(src,'.claude-plugin/plugin.json')))
const id = manifest.name + '-glass'
check(/^[a-z0-9-]+$/.test(id) && !manifest.name.endsWith('-glass'), 'Expected a stock plugin')
let shader = read(join(src,'hooks/shader.ts'))
let hook = read(join(src,'hooks/register.tsx'))
check(!/\b(composer|values|glassPanel)\b/.test(shader.replace(/\/\/.*/g,'')), 'Existing shader inputs require manual integration')
const picture = /const (\w+)\s*=\s*picture\(\(p\)(?:\s*:\s*vec4)?\s*=>\s*\{/
const name = shader.match(picture)?.[1]
const passes = /passes:\s*\[([^\]]*)\]/
const list = shader.match(passes)?.[1].split(',').map(x=>x.trim()).filter(Boolean)
check(name && list?.at(-1) === name && shader.match(/\bpicture\(/g)?.length === 1, 'Expected a single final picture pass')
const imports = /import\s*\{([^}]+)\}\s*from ['"]claude-code\/shader['"]/
check(imports.test(shader), 'Expected named shader imports')
shader = shader.replace(imports, (_,names)=>{
  const all = new Set([...names.split(',').map(x=>x.trim()).filter(Boolean), ...'values composer abs buffer clamp exp max min mix sqrt vec2 vec4'.split(' ')])
  return "import { "+[...all].join(', ')+" } from 'claude-code/shader'"
})
if (!/import type\s*\{[^}]*\bBuffer\b/.test(shader)) shader = "import type { Buffer } from 'claude-code/shader'\n"+shader
const liquid = flags.includes('--liquid')
let blur = part('blur').replace('GLASS_SOURCE',liquid?'dye':'glassScene')
const pane = part('pane')
if (liquid) {
  const end = '  return vec4((0.012 + r) * edge, (0.01 + g) * edge, (0.032 + b) * edge, 1)'
  check(shader.includes(end) && name === 'pool' && list.includes('dye'), 'Unsupported Liquid Light revision')
  shader = shader.replace(picture, match=>blur+'\n'+match).replace(end,pane+'\n'+end)
  list.splice(-1,0,'glassHorizontal','glassFrost')
} else {
  // Finished scene RGB has already been tone mapped.
  blur = blur.replace(/\(1-exp\(-1\.65\*ink\.([xyz])\)\)/g,'ink.$1')
  shader = shader.replace(picture,"const glassScene: Buffer = buffer({scale:1,filter:'mipmap'},(p):vec4=>{")
  const final = [
    blur, 'const '+name+' = picture((p):vec4=>{',
    '  const u=p.point.x/size.x', '  const v=p.point.y/size.y',
    '  const color=glassScene.sample(vec2(u,v))',
    '  let r=color.x','  let g=color.y','  let b=color.z',pane,
    '  return vec4(r,g,b,color.w)','})',''
  ].join('\n')
  check(shader.includes('export default shader('),'Expected a default shader export')
  shader = shader.replace('export default shader(',final+'export default shader(')
  list.splice(-1,0,'glassScene','glassHorizontal','glassFrost')
}
shader = shader.replace(passes,'passes: ['+list.join(', ')+']')
const handler = /(component:\s*['"]Backdrop['"]\s*\},\s*)(?:async )?(\(\$,\s*e,\s*next\)\s*=>)/
const binding = /const \{ Shader \} = \$\.ui\.resolve\(e\)[^\n]*/
const element = /<Shader module=["']\.\/shader\.ts["']>/
check(handler.test(hook) && binding.test(hook) && element.test(hook) && hook.includes('$.plugin.name'), 'Unsupported Backdrop registration')
hook = part('token-panel')+'\n'+hook.replace(handler,'$1async $2')
  .replace(binding,'const { Shader } = $.ui.resolve(e)\n    const panel = await read($,tokenPanel).catch(()=>null)')
  .replace(element,'<Shader module="./shader.ts" values={{open:panel?.sheetOpen ? 1 : 0}}>')
  .replace(/const SCENE_NAME = ['"][^'"]+['"]/, "const SCENE_NAME = '"+id+"'")
let scene
if (flags.includes('--purple')) {
  // Swap the theme's whole palette. Liquid Light's water and ink change to match.
  const palette = /\bmakeColors\(\{\n[\s\S]*?\n\}\)/g
  check(hook.match(palette)?.length === 1, 'Expected a single makeColors palette')
  hook = hook.replace(palette, () => part('purple'))
    .replace(/(\btint:\s*)['"][^'"]*['"]/g, "$1'#1c0d33'")
    .replace(/(\boverrideColorScheme:\s*)['"]light['"]/g, "$1'dark'")
  if (liquid) {
    const wheel = /\/\/ A color from a wheel[^\n]*\n(?:const wheel[RGB] = [^\n]*\n){3}/
    const weight = '0.3 * r + 0.55 * g + 0.15 * b'
    check(wheel.test(shader) && shader.includes(weight), 'Unsupported Liquid Light ink')
    // The shine follows the ink's thickness, so weigh it for ink with little green.
    shader = shader.replace(wheel, () => part('purple-ink')+'\n').replace(weight, '0.4 * r + 0.25 * g + 0.35 * b')
      .replace(/  return vec4\(\(0\.012 \+ r\)[^\n]*/, () => part('purple-water'))
    // Less GPU work and a softer press, so the app is less likely to swap in the fallback picture.
    for (const [from, to] of [
      ['each of its twelve runs', 'each of its eight runs'],
      ['repeat: 12 }', 'repeat: 8 }'],
      ['const dye: Buffer = buffer({ scale: 0.5,', 'const dye: Buffer = buffer({ scale: 0.4,'],
      ['burst * 2600 * dx', 'burst * 1800 * dx'],
      ['burst * 2600 * dy', 'burst * 1800 * dy'],
      ['clamp(1 - finger.age * 4, 0, 1) * exp(-d2 / 5200) * 16 * dt', 'clamp(1 - finger.age * 3, 0, 1) * exp(-d2 / 5200) * 9 * dt'],
    ]) {
      check(shader.split(from).length === 2, 'Unsupported Liquid Light revision')
      shader = shader.replace(from, to)
    }
    // The fallback picture gets the same water, ink and dimming.
    const paint = {
      '#030208':'#120722', '#0b0a1c':'#1c0d33', '#2fd9c8':'#4a5bff', '#4be36a':'#7a2bff', '#b8fff4':'#cfd0ff', '#d6ffd0':'#dfccff',
      '"0.08\\"':'"0.045\\"', '"0.12\\"':'"0.0675\\"', '"0.16\\"':'"0.09\\"', '"0.2\\"':'"0.1125\\"', '".7\\"':'".4\\"',
    }
    const colors = /#(?:030208|0b0a1c|2fd9c8|4be36a|b8fff4|d6ffd0)|(?<=stroke-opacity=\\)"(?:0\.08|0\.12|0\.16|0\.2|\.7)\\"/g
    scene = read(join(src,'hooks/scene.js')).replace(colors, match => paint[match])
  }
}
function verifyTree(path) {
  for (const item of readdirSync(path,{withFileTypes:true})) {
    check(item.isDirectory() || item.isFile(), 'Only regular files and directories supported')
    if (item.isDirectory()) verifyTree(join(path,item.name))
  }
}
for (const folder of ['hooks','.claude-plugin']) verifyTree(join(src,folder))
mkdirSync(dst)
for (const folder of ['hooks','.claude-plugin']) cpSync(join(src,folder),join(dst,folder),{recursive:true})
writeFileSync(join(dst,'hooks/shader.ts'),shader)
writeFileSync(join(dst,'hooks/register.tsx'),hook)
if (scene) writeFileSync(join(dst,'hooks/scene.js'),scene)
writeFileSync(join(dst,'.claude-plugin/plugin.json'),JSON.stringify({...manifest,name:id},null,2)+'\n')
console.log('Created '+id+' in '+dst+'. Validate before installing.')
