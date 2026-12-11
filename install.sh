#!/usr/bin/env bash
# Installs TradeThesis on this computer. One line:
#   curl -fsSL https://tradethesis.cogniheim.com/install.sh | bash
# Or, inside a downloaded copy:  ./install.sh
# Anything missing is installed first: Homebrew, Node.js, Apple's command line
# tools and Claude Code. Tools you already have are left alone.
# Set TRADETHESIS_NO_AI=1 to skip Claude Code.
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

has() { command -v "$1" >/dev/null 2>&1; }
# True when a person can answer questions, even if the script arrived through a pipe.
has_tty() { { : </dev/tty; } 2>/dev/null; }

find_brew() {
  local b
  for b in "$(command -v brew || true)" /opt/homebrew/bin/brew /usr/local/bin/brew /home/linuxbrew/.linuxbrew/bin/brew; do
    if [ -n "$b" ] && [ -x "$b" ]; then echo "$b"; return 0; fi
  done
  return 1
}

# Puts brew and what it installs first on PATH, for the rest of this script.
use_brew() {
  local prefix; prefix="$("$1" --prefix)"
  export PATH="$prefix/bin:$prefix/sbin:$PATH"
  hash -r
}

# So that new terminal windows can find brew too.
remember_brew() {
  local profile line
  case "$(basename "${SHELL:-}")" in
    zsh) profile="$HOME/.zprofile" ;;
    bash) if [ "$(uname)" = "Darwin" ]; then profile="$HOME/.bash_profile"; else profile="$HOME/.profile"; fi ;;
    *) profile="$HOME/.profile" ;;
  esac
  line="eval \"\$($1 shellenv)\""
  grep -qsF "$line" "$profile" || printf '\n%s\n' "$line" >>"$profile"
}

ensure_brew() {
  local brew
  if brew="$(find_brew)"; then use_brew "$brew"; return 0; fi
  say "Installing Homebrew (it may ask for your Mac password)"
  [ -n "$TMP" ] || TMP="$(mktemp -d)"
  curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh -o "$TMP/brew.sh" || return 1
  if has_tty; then /bin/bash "$TMP/brew.sh" </dev/tty || return 1
  else NONINTERACTIVE=1 /bin/bash "$TMP/brew.sh" </dev/null || return 1
  fi
  brew="$(find_brew)" || return 1
  use_brew "$brew"
  remember_brew "$brew"
}

# brew_get <package> <what to say if it cannot be installed>
brew_get() {
  ensure_brew || die "Homebrew could not be installed. $2"
  say "Installing $1"
  if brew list --formula "$1" >/dev/null 2>&1; then brew upgrade "$1" </dev/null || die "$2"
  else brew install "$1" </dev/null || die "$2"
  fi
  hash -r
}

node_ok() { has node && has npm && [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 22 ]; }

# Apple's compiler, used to build the menu bar icon. /usr/bin/swiftc exists
# even without the tools, so ask xcode-select instead.
has_swift() { xcode-select -p >/dev/null 2>&1 && swiftc --version >/dev/null 2>&1; }

ensure_swift() {
  [ "$(uname)" = "Darwin" ] || return 0
  has_swift && return 0
  say "Installing Apple's command line tools. Click Install in the window that opens."
  xcode-select --install >/dev/null 2>&1 || true
  # Without a person at the screen there is nobody to click, so do not wait.
  if has_tty; then
    echo "  Waiting for it to finish (up to 20 minutes). Press Ctrl-C to stop."
    local i
    for i in $(seq 1 240); do has_swift && return 0; sleep 5; done
  fi
  echo "  Not installed yet. Continuing without the menu bar icon."
}

ensure_ai() {
  [ -z "${TRADETHESIS_NO_AI:-}" ] || return 0
  if has claude || has codex || [ -x "$HOME/.local/bin/claude" ]; then return 0; fi
  say "Installing Claude Code"
  [ -n "$TMP" ] || TMP="$(mktemp -d)"
  # The app works without an AI, so a failure here is not fatal.
  if curl -fsSL https://claude.ai/install.sh -o "$TMP/claude.sh" && bash "$TMP/claude.sh" </dev/null; then
    export PATH="$HOME/.local/bin:$PATH"
    hash -r
  else
    echo "  Could not install Claude Code. Get it later from https://claude.com/claude-code"
  fi
}

ensure_tools() {
  say "Checking your computer"
  # A Mac gets Homebrew up front. Linux only gets it if something is missing.
  if [ "$(uname)" = "Darwin" ]; then
    ensure_brew || echo "  Could not install Homebrew. Continuing; it is only needed if something else is missing."
  elif found="$(find_brew)"; then use_brew "$found"
  fi
  has curl || brew_get curl "Install curl, then run this again."
  has rsync || brew_get rsync "Install rsync, then run this again."
  node_ok || brew_get node "Get Node.js 22 or newer from https://nodejs.org and run this again."
  node_ok || die "Node.js 22 or newer is still not the one being used. Check: which node"
  ensure_swift
  ensure_ai
}

# Everything is inside main, so a half-downloaded script does nothing.
main() {
ensure_tools

SOURCE=""
if [ -n "$SCRIPT" ] && [ -f "$(dirname "$SCRIPT")/apps/web/package.json" ]; then
  SOURCE="$(cd "$(dirname "$SCRIPT")" && pwd)"
else
  say "Downloading TradeThesis"
  [ -n "$TMP" ] || TMP="$(mktemp -d)"
  SOURCE="$TMP/source"
  if [ -n "$REPO" ]; then
    has git || brew_get git "git is needed to download from $REPO."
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
if [ "$(uname)" = "Darwin" ] && has_swift; then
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
if has claude || [ -x "$HOME/.local/bin/claude" ]; then echo "  Claude Code found. To sign in, run: claude"; else echo "  Claude Code not found: https://claude.com/claude-code"; fi
if has codex; then echo "  Codex (ChatGPT) found. Sign in with: codex login"; else echo "  Codex (ChatGPT) not found: npm install -g @openai/codex"; fi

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
