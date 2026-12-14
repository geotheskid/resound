import { existsSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, dialog, nativeImage, type BaseWindow } from 'electron'

/*
 * Customize → Icon → Your own picture: chosen in main's own dialog (no path ever reaches a
 * renderer), shrunk to a 128px square PNG in the profile, and handed to our views as a data URL.
 */

const SIDE = 128
const MAX_BYTES = 20 * 1024 * 1024

function iconFile(): string {
  return join(app.getPath('userData'), 'custom-icon.png')
}

/** Your icon as a `data:image/png` URL, or '' while there is none. */
export function customIconDataUrl(): string {
  if (!existsSync(iconFile())) return ''
  const image = nativeImage.createFromPath(iconFile())
  return image.isEmpty() ? '' : image.toDataURL()
}

/** Ask for a picture and keep it. Answers whether one was stored. */
export async function chooseCustomIcon(window: BaseWindow | null): Promise<boolean> {
  const options: Electron.OpenDialogOptions = {
    title: 'Choose a picture for ReSound’s icon',
    properties: ['openFile'],
    filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
  }
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  const path = result.filePaths[0]
  if (result.canceled || !path) return false
  try {
    if (statSync(path).size > MAX_BYTES) return false
  } catch {
    return false
  }
  const image = nativeImage.createFromPath(path)
  if (image.isEmpty()) return false
  // A square from the middle, so a wide picture is not squashed.
  const { width, height } = image.getSize()
  const side = Math.min(width, height)
  const square = image.crop({
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    width: side,
    height: side
  })
  writeFileSync(
    iconFile(),
    square.resize({ width: SIDE, height: SIDE, quality: 'best' }).toPNG()
  )
  return true
}
