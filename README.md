# Claude Glass

![Purple liquid behind a chat, with frosted glass under the text](images/liquid-glass.png)

Puts a frosted glass panel behind the chat in Claude Code desktop, on top of almost any animated theme. The panel follows the message box, and its soft edges fade into the theme close to the box's sides. It runs behind Token Optimizer's bar, if you have it.

It makes a **copy** of a theme with the glass added. The original theme is never changed.

## Use it

You need [Node.js](https://nodejs.org) 22 or newer and a theme folder on your computer. ClaudeFolio's [theme collection](https://github.com/claudefoliothemes/claude-code-themes) works well.

**1. Build a copy with glass.** Run this in this folder, with your own paths. The second folder must not exist yet.

```powershell
node apply.mjs "C:\Themes\light-ribbons-live" "C:\Themes\light-ribbons-live-glass"
```

For Liquid Light Live, add `--liquid` at the end. It gives that theme brighter, more colorful glass.

Add `--purple` to any theme for deep purple app colors with neon accents. With `--liquid` too, the liquid turns magenta, violet and blue, and 44% dimmer:

```powershell
node apply.mjs "C:\Themes\liquid-light-live" "C:\Themes\liquid-purple" --liquid --purple
```

**2. Check the copy.**

```powershell
claude plugin validate "C:\Themes\light-ribbons-live-glass"
```

**3. Install it.** Turn off your current theme first, since only one can show at a time.

```powershell
Copy-Item -Recurse "C:\Themes\light-ribbons-live-glass" "$HOME\.claude\skills\light-ribbons-live-glass"
```

**4. Load it.** Type `/reload-plugins` in Claude Code, then switch to another conversation and back.

To remove it, move that folder out of `.claude\skills`, then repeat step 4.

## Finished themes

Ready to install, no building needed. All have deep purple app colors with neon accents.

| Folder | What it is |
| --- | --- |
| `themes/liquid-glass` | Purple liquid that reacts to the pointer and clicks, with soft-edged frosted glass behind the chat |
| `themes/liquid-glass-full` | The same liquid, softly frosted across the whole window |
| `themes/purple-gradient` | A calm, slow purple gradient. No glass or click effects |

**Liquid glass, just after a click**

![A burst of magenta ink spreading from a click beside the chat](images/liquid-glass-click.png)

**Liquid glass, full window**

![Soft, blurred purple liquid across the whole window](images/liquid-glass-full.png)

**Purple gradient**

![A dark purple gradient behind a chat](images/purple-gradient.png)

These pictures are drawn from the themes' own code with a sample chat on top. They are not screenshots of Claude.

Only one can be installed at a time. Move the old theme's folder out of `.claude\skills`, then copy the new one in, for example:

```powershell
Copy-Item -Recurse "themes\liquid-glass" "$HOME\.claude\skills\liquid-glass"
```

Then type `/reload-plugins`, and switch to another conversation and back.

**Stuck on a still picture after a restart?** If Claude is force closed while a live background plays, it won't play one again for 5 minutes. Wait, then switch to another conversation and back.

## Which themes work

| Theme | Works? |
| --- | --- |
| Live themes (they have a `hooks/shader.ts` file) | Yes |
| Plain animated themes | Yes |
| Themes that only change colors | No, there is no background to frost |

Every ClaudeFolio theme with a background builds and passes Claude's plugin check (150 themes, December 2026). Only Liquid Light Live and ASCII Campfire Live have been tried on a real screen.

If your graphics card is busy, or Reduce Motion is on, Claude shows a theme's simple picture instead. That picture has no glass and doesn't react to clicks. For live themes, it doesn't move either, and it is a little darker so text stays readable. For purple Liquid Light, it is plain dark purple, so the liquid fades straight in.

## What each file does

| File | What it does |
| --- | --- |
| `apply.mjs` | The tool you run. Copies a theme and adds the glass. |
| `purple.mjs` | The `--purple` look: app colors, ink colors and brightness. **Edit this to change the colors.** |
| `shade.mjs` | Turns off Claude's own dark layer behind the chat, which showed as an outline, and shades the glass instead. |
| `still.mjs` | Stops the hidden picture behind a live theme from moving, which saves a lot of graphics power. |
| `templates/glass.ts.txt` | The glass itself: its shape, blur and color. **Edit this to change the glass.** |
| `templates/picture-live.ts.txt` | Puts the glass over a live theme. |
| `templates/picture-plain.ts.txt` | Puts the glass over a plain animated theme. |
| `themes/` | The finished themes, with ClaudeFolio's license. |
| `images/` | The pictures in this guide. |
| `test.mjs` | Checks that the tool still works. Run `node --test`. |

## How it stays light

- **The hidden picture stays still.** Live themes keep a simple picture underneath, and Claude kept redrawing it while it moved. Stopping it cut Liquid Light from about 13% of an RTX 5080 to about 2%, on a 239 Hz screen.
- The full background isn't drawn where the panel covers it.
- The blur runs at a quarter of the size, only near the panel, with 9 samples each way.
- Liquid Light's glass reuses ink the theme has already drawn.

## License and credit

The tool is free to use, change and share under the MIT license (see `LICENSE`).

The themes belong to their authors. Keep their license and name with any copy you share. The ones in `themes/` are changed versions of ClaudeFolio's Liquid Light Live (MIT, see `themes/LICENSE`).
