/**
 * General → Start when you log in, on Linux: an XDG autostart entry. Pure; main/autostart.ts
 * writes it. The path is quoted for the Exec key's own rules, so a space in it cannot split it.
 */

/** A path quoted for a .desktop file's Exec key. */
export function quoteExec(path: string): string {
  return `"${path.replace(/(["`$\\])/g, '\\$1')}"`
}

export function autostartEntry(executable: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=#1 Skids ReSound',
    'Comment=Opens ReSound as the pill when you log in',
    // The Castlabs Electron dies at startup while CHROME_DESKTOP is set (CLAUDE.md §1).
    `Exec=env -u CHROME_DESKTOP ${quoteExec(executable)} --autostart`,
    'Icon=resound',
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    'X-KDE-autostart-after=panel',
    ''
  ].join('\n')
}
