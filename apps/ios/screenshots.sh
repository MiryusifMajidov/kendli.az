#!/usr/bin/env bash
# Opens the simulator build and photographs its screens. Fails when the app has crashed on any of them.
set -euo pipefail
APP="$1"
cd "$(dirname "$0")"
# The largest iPhone: App Store Connect wants its size.
DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
phones = [d for r in json.load(sys.stdin)['devices'].values() for d in r if d['name'].startswith('iPhone')]
print(([d for d in phones if 'Pro Max' in d['name']] or phones)[-1]['udid'])")
xcrun simctl boot "$DEVICE" && xcrun simctl bootstatus "$DEVICE"
xcrun simctl status_bar "$DEVICE" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
xcrun simctl install "$DEVICE" "$APP"
mkdir -p shots
CRASHED=0
# shot <file> <seconds> [launch arguments]
shot() {
  local file="$1" seconds="$2"; shift 2
  xcrun simctl terminate "$DEVICE" az.sifte.app 2>/dev/null || true
  xcrun simctl launch "$DEVICE" az.sifte.app "$@"
  sleep "$seconds"
  xcrun simctl io "$DEVICE" screenshot "shots/$file.png"
  if ! xcrun simctl spawn "$DEVICE" launchctl list | grep az.sifte.app >/dev/null; then echo "CRASHED on $file"; CRASHED=1; fi
}
shot feed-az 25
shot feed-ru 12 -AppleLanguages "(ru)"
shot listing 14 -openScreen "listing:3e9e3417-716b-4fe2-8d77-709a024280f3"
shot map 16 -openScreen map:market
shot search 12 -openScreen search:traktor
shot land 12 -openScreen land
shot services 12 -openScreen services
shot settings 8 -openScreen settings
shot login 8 -openScreen login
shot profile 8 -openScreen profile
shot post 8 -openScreen post
shot inbox 8 -openScreen inbox
exit $CRASHED
