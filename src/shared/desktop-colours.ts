/**
 * Customize → Share my colour with the desktop, pure: the accent in the formats other programs
 * read, written by main to ~/.config/resound/. Hyprland's Lua config can `dofile` the Lua one,
 * anything that reads CSS or JSON the others.
 */

export type DesktopColours = { accent: string; accent2: string; background: string }

const HEX = /^#[0-9a-f]{6}$/i

export function safeColours(c: DesktopColours): DesktopColours {
  return {
    accent: HEX.test(c.accent) ? c.accent.toLowerCase() : '#b48cff',
    accent2: HEX.test(c.accent2) ? c.accent2.toLowerCase() : '#7f9cff',
    background: HEX.test(c.background) ? c.background.toLowerCase() : '#050507'
  }
}

/** File name → contents. */
export function desktopColourFiles(input: DesktopColours): Record<string, string> {
  const c = safeColours(input)
  const bare = (hex: string): string => hex.slice(1)
  return {
    'colours.json': JSON.stringify(c, null, 2) + '\n',
    'colours.css': `:root {\n  --resound-accent: ${c.accent};\n  --resound-accent-2: ${c.accent2};\n  --resound-background: ${c.background};\n}\n`,
    // Hyprland 0.57's Lua config: `local rs = dofile(os.getenv("HOME") .. "/.config/resound/colours.lua")`
    'colours.lua': `-- Written by ReSound. Use: local rs = dofile(os.getenv("HOME") .. "/.config/resound/colours.lua")\nreturn {\n  accent = "${c.accent}",\n  accent2 = "${c.accent2}",\n  background = "${c.background}",\n  border = "rgba(${bare(c.accent)}ee) rgba(${bare(c.accent2)}ee) 45deg",\n}\n`,
    // Hyprland's older config language: `source = ~/.config/resound/colours.conf`
    'colours.conf': `# Written by ReSound.\n$resound_accent = rgb(${bare(c.accent)})\n$resound_accent2 = rgb(${bare(c.accent2)})\n$resound_background = rgb(${bare(c.background)})\n`
  }
}
