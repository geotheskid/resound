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

# Unpacked rather than run as an AppImage: an AppImage needs FUSE 2 (libfuse.so.2), which many
# distributions no longer install. `--appimage-extract` needs no FUSE, and the unpacked app starts
# faster too.
mkdir -p "$opt" "$apps"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
(cd "$work" && "$appimage" --appimage-extract >/dev/null)
rm -rf "$opt/app" "$opt/ReSound.AppImage"
mv "$work/squashfs-root" "$opt/app"
chmod 755 "$opt/app"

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
Exec=env -u CHROME_DESKTOP "$opt/app/resound" %U
Icon=resound
Terminal=false
Categories=AudioVideo;Audio;Music;Player;
StartupWMClass=ReSound
Keywords=soundcloud;music;rezero;
EOF

update-desktop-database "$apps" 2>/dev/null || true
gtk-update-icon-cache -q "$icons" 2>/dev/null || true
echo "ReSound installed: look for it in your app menu, or run $opt/app/resound"
