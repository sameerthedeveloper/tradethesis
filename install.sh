#!/usr/bin/env bash
# Installs TradeThesis on this computer. One line:
#   curl -fsSL https://raw.githubusercontent.com/sameerthedeveloper/tradethesis/main/install.sh | bash
# Or, inside a downloaded copy:  ./install.sh
set -euo pipefail

# Empty when the script arrives through a pipe; then the app is downloaded.
SCRIPT="${BASH_SOURCE[0]:-}"
TT_HOME="${TRADETHESIS_HOME:-$HOME/.tradethesis}"
APPS_DIR="${TRADETHESIS_APPS:-$HOME/Applications}"
PORT="${TRADETHESIS_PORT:-3737}"
REPO="${TRADETHESIS_REPO:-}"
ARCHIVE="${TRADETHESIS_ARCHIVE:-https://github.com/sameerthedeveloper/tradethesis/archive/refs/heads/main.tar.gz}"
APP="$TT_HOME/app"
TMP=""
trap '[ -z "$TMP" ] || rm -rf "$TMP"' EXIT

say() { printf '\033[1m▸ %s\033[0m\n' "$1"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

# Everything is inside main, so a half-downloaded script does nothing.
main() {
say "Checking your computer"
command -v node >/dev/null || die "Node.js is needed (version 22 or newer). Get it from https://nodejs.org and run this again."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Node.js $(node -v) is too old. Version 22 or newer is needed."
command -v npm >/dev/null || die "npm is needed."
command -v rsync >/dev/null || die "rsync is needed."
command -v curl >/dev/null || die "curl is needed."

SOURCE=""
if [ -n "$SCRIPT" ] && [ -f "$(dirname "$SCRIPT")/apps/web/package.json" ]; then
  SOURCE="$(cd "$(dirname "$SCRIPT")" && pwd)"
else
  say "Downloading TradeThesis"
  TMP="$(mktemp -d)"
  SOURCE="$TMP/source"
  if [ -n "$REPO" ]; then
    command -v git >/dev/null || die "git is needed to download from $REPO."
    git clone --quiet --depth 1 "$REPO" "$SOURCE"
  else
    curl -fsSL "$ARCHIVE" -o "$TMP/source.tar.gz" || die "Could not download TradeThesis. Check your internet connection, and that the GitHub repository is public."
    mkdir -p "$SOURCE"
    tar -xzf "$TMP/source.tar.gz" -C "$SOURCE" --strip-components=1
  fi
  [ -f "$SOURCE/apps/web/package.json" ] || die "The download does not look like TradeThesis."
fi

# Never overwrite a folder this installer did not create.
if [ -d "$APP" ] && [ ! -f "$APP/.tradethesis-install" ]; then die "$APP exists but was not made by this installer."; fi
if [ -x "$TT_HOME/bin/tradethesis" ]; then say "Stopping the old version"; "$TT_HOME/bin/tradethesis" stop || true; fi

say "Copying files to $APP"
mkdir -p "$APP" "$TT_HOME/bin" "$TT_HOME/data"
# Your keys and saved data are never copied from the source folder.
rsync -a --delete --exclude node_modules --exclude .next --exclude '.env*' --exclude .data --exclude .git --exclude .tradethesis-install "$SOURCE/" "$APP/"
touch "$APP/.tradethesis-install"

say "Installing packages (a few minutes the first time)"
(cd "$APP" && npm install --no-fund --no-audit --loglevel=error </dev/null)
say "Building"
(cd "$APP" && npm run build >"$TT_HOME/build.log" 2>&1 </dev/null) || die "Build failed. See $TT_HOME/build.log"

if [ ! -f "$TT_HOME/keys.env" ]; then
  (umask 077; cat >"$TT_HOME/keys.env" <<'KEYS'
# Optional. Without these, TradeThesis uses made-up demo prices.
# For live NSE data, add your Groww API keys, then restart from the menu bar.
# GROWW_TOTP_TOKEN=
# GROWW_TOTP_SECRET=
KEYS
  )
fi

cp "$APP/desktop/tradethesis" "$TT_HOME/bin/tradethesis"
chmod +x "$TT_HOME/bin/tradethesis"
{
  printf 'PORT=%q\n' "$PORT"
  printf 'NODE=%q\n' "$(command -v node)"
  # Saved so the menu bar app can find node, claude and codex.
  printf 'TOOL_PATH=%q\n' "$PATH"
  printf 'APPS_DIR=%q\n' "$APPS_DIR"
} >"$TT_HOME/config"

MENU=""
if [ "$(uname)" = "Darwin" ] && command -v swiftc >/dev/null; then
  say "Building the menu bar app"
  BUNDLE="$APPS_DIR/TradeThesis.app"
  pkill -f "$BUNDLE/Contents/MacOS/TradeThesis" 2>/dev/null || true
  mkdir -p "$BUNDLE/Contents/MacOS"
  swiftc -O "$APP/desktop/MenuBar.swift" -o "$BUNDLE/Contents/MacOS/TradeThesis"
  cat >"$BUNDLE/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>TradeThesis</string>
  <key>CFBundleIdentifier</key><string>com.tradethesis.menubar</string>
  <key>CFBundleExecutable</key><string>TradeThesis</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSUIElement</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>TTHome</key><string>$TT_HOME</string>
  <key>TTPort</key><string>$PORT</string>
</dict></plist>
PLIST
  codesign --force --sign - "$BUNDLE" >/dev/null 2>&1 || true
  MENU="$BUNDLE"
fi

say "Looking for an AI to use"
command -v claude >/dev/null || [ -x "$HOME/.local/bin/claude" ] && echo "  Claude Code found" || echo "  Claude Code not found: https://claude.com/claude-code"
command -v codex >/dev/null && echo "  Codex (ChatGPT) found. Sign in with: codex login" || echo "  Codex (ChatGPT) not found: npm install -g @openai/codex"

echo
say "Installed"
if [ -n "$MENU" ]; then
  echo "  Look for the chart icon in your menu bar. Next time, open $MENU"
  [ -n "${TRADETHESIS_NO_LAUNCH:-}" ] || open "$MENU"
else
  [ "$(uname)" = "Darwin" ] && echo "  (For the menu bar icon, run: xcode-select --install, then install again.)"
  echo "  Start it with: $TT_HOME/bin/tradethesis open"
  [ -n "${TRADETHESIS_NO_LAUNCH:-}" ] || "$TT_HOME/bin/tradethesis" open
fi
echo "  Remove it any time with: $TT_HOME/bin/tradethesis uninstall"
}

main "$@"
