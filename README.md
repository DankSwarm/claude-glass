# Claude Glass

Preset 11 adds a frosted reading panel to compatible Claude Code desktop live themes. The panel follows the message box when a side panel moves. It shortens when Token Optimizer expands. The original theme stays intact.

## Build a theme

Use Node.js 22 or newer and a trusted, unpacked theme. Run these examples from the repository folder. Replace the example paths with your own. Each output folder must be new.

```powershell
# Liquid Light Live 0.1.0, matching the original Preset 11
node apply.mjs "C:\Themes\liquid-light-live" "C:\Themes\liquid-light-live-glass" --liquid
claude plugin validate "C:\Themes\liquid-light-live-glass"

# The same theme with deep and neon purple app colors
node apply.mjs "C:\Themes\liquid-light-live" "C:\Themes\liquid-light-live-purple" --liquid --purple
claude plugin validate "C:\Themes\liquid-light-live-purple"

# Other compatible live themes
node apply.mjs "C:\Themes\light-ribbons-live" "C:\Themes\light-ribbons-live-glass"
claude plugin validate "C:\Themes\light-ribbons-live-glass"
```

`--purple` works with or without `--liquid`. It replaces the theme's app colors and glass tint and always uses dark mode. With `--liquid`, the ink also turns magenta, violet and blue, 44% dimmer, over deep purple water. Clicks are softer, and the liquid uses less GPU time so the app is less likely to swap in the fallback image. Other themes keep their own background colors.

The generator copies the plugin manifest and hooks, edits the copy, and adds a glass suffix to the plugin name. It never installs the result. Keep generated themes outside this repository. They contain the original author's files.

## Install and undo

After validation passes, check the generated files and the GPU estimate. In Claude Code, disable the stock theme and any other active backdrop. Copy the generated folder to the user skills directory. For example, on Windows run

```powershell
$target = Join-Path $HOME '.claude/skills/light-ribbons-live-glass'
if (Test-Path $target) { throw 'Destination already exists' }
Copy-Item -LiteralPath 'C:\Themes\light-ribbons-live-glass' -Destination $target -Recurse
```

Run `/reload-plugins` in Claude Code, then reopen the Code conversation. Check the animation, side panel and both Token Optimizer heights. To undo, move the generated folder outside `.claude/skills`, enable the original theme and reload plugins. Rebuild from a fresh stock copy after theme updates.

## How it works

- `blur.ts.txt` applies two 13-sample Gaussian passes, first horizontally and then vertically. The kernel uses six render pixels between taps. Liquid Light samples its dye field and compresses highlights before blurring. The general adapter renders the theme's final picture to a texture first.
- `pane.ts.txt` uses the composer edges, a 14-unit corner radius and 128 or 218 units of clearance. The tint is 0.104 and the blurred color multiplier is 0.91. Change these constants in the templates before building a fresh copy.
- `purple.ts.txt` holds the `--purple` palette. Edit its hex colors before building to make your own. `purple-ink.ts.txt` sets the ink's colors. `purple-water.ts.txt` sets the color of the water behind the ink, and its `glow` sets the ink's brightness.
- `token-panel.ts.txt` declares the Token Optimizer session input. The hook reads its sheetOpen flag without writing to the plugin. An unavailable session defaults to collapsed spacing. If you never use Token Optimizer, adjust the 128-unit allowance to suit your composer.

## Compatibility

Validated with Claude Code 2.1.355 on Windows against Liquid Light Live 0.1.0 and Light Ribbons Live. Liquid Light was also checked visually. Validation alone cannot guarantee live playback. Slower GPUs or reduced motion can select the theme's original fallback image, which has no added glass.

This is a shader adapter. Static SVG themes, themes with custom shader inputs, unusual registration code, additional asset folders or incompatible pass budgets require manual work. The script expects hooks/shader.ts with a single final picture pass and hooks/register.tsx with the ClaudeFolio Backdrop handler. For custom integrations, put the blur passes before the final picture, supply the source texture, and blend the pane into the final RGB values. Keep the source theme's license and attribution when using or distributing its files.
