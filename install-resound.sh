#!/usr/bin/env bash
# Installs the ReSound AppImage built into release/ for the current user only:
# ~/.local/opt/resound, an app-menu entry and an icon. No root, nothing system-wide.
# Run again after rebuilding to update; run with --uninstall to remove it.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
opt="$HOME/.local/opt/resound"
apps="$HOME/.local/share/applications"
icons="$HOME/.local/share/icons/hicolor"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -rf "$opt" "$apps/resound.desktop"
  for size in 16 22 24 32 48 64 128 256 512; do
    rm -f "$icons/${size}x${size}/apps/resound.png"
  done
  update-desktop-database "$apps" 2>/dev/null || true
  echo "ReSound removed. Your sign-in and settings stay in ~/.config/ReSound."
  exit 0
fi

appimage="$(ls -t "$here"/release/ReSound-*.AppImage 2>/dev/null | head -n1 || true)"
if [[ -z "$appimage" ]]; then
  echo "No AppImage in release/. Build one first:  npm run dist:linux" >&2
  exit 1
fi

# Installed as the AppImage file itself whenever FUSE 2 (libfuse.so.2) is there, because only an
# AppImage can update itself: electron-updater replaces this file with the new release's. Without
# FUSE 2 (many distributions no longer install it; on Arch: sudo pacman -S fuse2) it is unpacked
# instead with `--appimage-extract`, which needs no FUSE, but that copy cannot update itself.
mkdir -p "$opt" "$apps"
# Not `grep -q`: it stops reading early, ldconfig dies on the closed pipe, and with pipefail the
# whole test reads false even with FUSE 2 there.
if ldconfig -p 2>/dev/null | grep 'libfuse\.so\.2' >/dev/null; then
  rm -rf "$opt/app"
  install -m 755 "$appimage" "$opt/ReSound.AppImage"
  exe="$opt/ReSound.AppImage"
  updates="it updates itself from GitHub releases"
else
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  (cd "$work" && "$appimage" --appimage-extract >/dev/null)
  rm -rf "$opt/app" "$opt/ReSound.AppImage"
  mv "$work/squashfs-root" "$opt/app"
  chmod 755 "$opt/app"
  exe="$opt/app/resound"
  updates="it can't update itself: install fuse2 (sudo pacman -S fuse2) and run this again"
fi

for size in 16 22 24 32 48 64 128 256 512; do
  mkdir -p "$icons/${size}x${size}/apps"
  install -m 644 "$here/build-resources/icons/${size}x${size}.png" \
    "$icons/${size}x${size}/apps/resound.png"
done

# `env -u CHROME_DESKTOP`: the Widevine (Castlabs) Electron build dies at startup whenever that
# variable is set, and some desktops and terminals set it.
cat > "$apps/resound.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=#1 Skids ReSound
GenericName=SoundCloud Player
Comment=A glassy, Re:Zero-themed SoundCloud client
Exec=env -u CHROME_DESKTOP "$exe" %U
Icon=resound
Terminal=false
Categories=AudioVideo;Audio;Music;Player;
StartupWMClass=ReSound
Keywords=soundcloud;music;rezero;
EOF

update-desktop-database "$apps" 2>/dev/null || true
gtk-update-icon-cache -q "$icons" 2>/dev/null || true
echo "ReSound installed: look for it in your app menu, or run $exe ($updates)"
