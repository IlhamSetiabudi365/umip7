#!/usr/bin/env bash
# Installs the debug APK on the emulator and turns on the UMIP7 accessibility service (development only).
# Usage: bash scripts/android/install.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/android/env.sh
APK=android/app/build/outputs/apk/debug/app-debug.apk
PKG=dev.umip7.agent
[ -f "$APK" ] || { echo "No APK. Build it: cd android && ./gradlew assembleDebug" >&2; exit 1; }
"$ADB" wait-for-device
# adb.exe is a Windows program, so give it the Windows path of the file.
"$ADB" install -r "$(wslpath -w "$APK")"
# Turn on the service, keeping any other services the user already has on.
current=$("$ADB" shell settings get secure enabled_accessibility_services | tr -d '\r')
svc="$PKG/$PKG.AgentService"
if [[ "$current" != *"$svc"* ]]; then
  new=$([ -z "$current" ] || [ "$current" = "null" ] && echo "$svc" || echo "$current:$svc")
  "$ADB" shell settings put secure enabled_accessibility_services "$new"
  "$ADB" shell settings put secure accessibility_enabled 1
fi
echo "Installed. Accessibility service: $("$ADB" shell settings get secure enabled_accessibility_services | tr -d '\r')"
