#!/usr/bin/env bash
# Opens the simulator build and takes a screenshot in each language. Fails when the app has crashed meanwhile.
set -euo pipefail
APP="$1"
cd "$(dirname "$0")"
DEVICE=$(xcrun simctl list devices available -j | python3 -c "import json,sys; print([d['udid'] for r in json.load(sys.stdin)['devices'].values() for d in r if d['name'].startswith('iPhone')][-1])")
xcrun simctl boot "$DEVICE" && xcrun simctl bootstatus "$DEVICE"
xcrun simctl install "$DEVICE" "$APP"
mkdir -p shots
xcrun simctl launch "$DEVICE" az.sifte.app
sleep 25 && xcrun simctl io "$DEVICE" screenshot shots/feed-az.png
xcrun simctl terminate "$DEVICE" az.sifte.app
xcrun simctl launch "$DEVICE" az.sifte.app -AppleLanguages "(ru)"
sleep 15 && xcrun simctl io "$DEVICE" screenshot shots/feed-ru.png
xcrun simctl spawn "$DEVICE" launchctl list | grep az.sifte.app
