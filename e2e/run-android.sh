#!/usr/bin/env bash
# Runs on the CI emulator: seeds a photo, starts the mock API and Metro, records video, runs Maestro.
set -uo pipefail
OUT=e2e-output
mkdir -p "$OUT/screenshots"

node e2e/mock-api.js > "$OUT/mock-api.log" 2>&1 &
npx react-native start --port 8081 > "$OUT/metro.log" 2>&1 &
sleep 20

adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
adb push e2e/assets/sample.jpg /sdcard/Pictures/sample.jpg
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/sample.jpg >/dev/null

# Warm the JS bundle so the first launch is not a blank screen.
curl -s "http://localhost:8081/index.bundle?platform=android&dev=true&minify=false" -o /dev/null

adb shell screenrecord --size 540x1170 --bit-rate 3000000 /sdcard/flow.mp4 &
REC=$!
maestro test e2e/flows/happy-path.yaml --format junit --output "$OUT/maestro-report.xml" --test-output-dir "$OUT/screenshots"
STATUS=$?
if [ $STATUS -ne 0 ]; then
  echo "=== DIAGNOSTICS: visible UI text ==="
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml | grep -o 'text="[^"]\+"' | head -40
  echo "=== DIAGNOSTICS: app errors from logcat ==="
  adb logcat -d | grep -E "FATAL|AndroidRuntime|ReactNativeJS|ReactNative:|UnsatisfiedLink|Invariant" | tail -60
  echo "=== DIAGNOSTICS: metro log tail ==="
  tail -30 "$OUT/metro.log"
fi
adb shell pkill -2 screenrecord; sleep 2
adb pull /sdcard/flow.mp4 "$OUT/flow-android-emulator.mp4" || true
adb logcat -d -t 3000 > "$OUT/logcat.txt" || true
exit $STATUS
