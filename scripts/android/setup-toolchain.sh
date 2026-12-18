#!/usr/bin/env bash
# Downloads the Linux Android build toolchain into tools/ (git-ignored) and checks every download.
# Versions follow AGP 9.5's compatibility table (developer.android.com/build/releases/gradle-plugin, Dec 2026):
# JDK 17, Gradle >= 9.6.0, SDK Build Tools 36.0.0, NDK 28.2.13676358, compile SDK up to API 37.
# Safe to run again: finished parts are skipped.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/android/env.sh
mkdir -p "$UMIP7_TOOLS/downloads"
DL="$UMIP7_TOOLS/downloads"

JDK_URL='https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_x64_linux_hotspot_17.0.21.1_2.tar.gz'
JDK_SHA256='0b0ac5eab6db6abaec68c9913bcddb31321e5da411c45073d520d9c125e6f7b4'
CMDLINE_URL='https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip'
CMDLINE_SHA1='004febf4fc1c08a429c3a8bb9811ce5b48c69652'   # from Google's repository2-3.xml
GRADLE_VERSION='9.9.4'
GRADLE_SHA256='b2e9488498a2495d12f499d55c9a16fc48b1961ef051d384e13276e333de9f9b'
# Installed with Google's Android CLI ('android sdk', the replacement for the deprecated sdkmanager).
SDK_PACKAGES=('cmdline-tools/latest' 'platform-tools' 'platforms/android-37.0' 'build-tools/36.0.0' 'ndk/28.2.13676358' 'cmake/4.1.2')

fetch() { # url file algorithm checksum
  local url=$1 file=$2 algo=$3 sum=$4
  if [ -f "$file" ] && echo "$sum  $file" | "${algo}sum" -c --status; then echo "OK        $(basename "$file")"; return; fi
  echo "Download  $(basename "$file")"
  curl -fL --retry 3 -o "$file.part" "$url"
  echo "$sum  $file.part" | "${algo}sum" -c --status || { rm -f "$file.part"; echo "Checksum mismatch: $file" >&2; exit 1; }
  mv "$file.part" "$file"
}

# 1. JDK 17 (Eclipse Temurin)
if [ ! -x "$JAVA_HOME/bin/java" ]; then
  fetch "$JDK_URL" "$DL/jdk17.tar.gz" sha256 "$JDK_SHA256"
  mkdir -p "$JAVA_HOME" && tar -xzf "$DL/jdk17.tar.gz" -C "$JAVA_HOME" --strip-components 1
fi

# 2. Android command-line tools (they include the Android CLI, `android`)
mkdir -p "$ANDROID_USER_HOME"
if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/android" ]; then
  fetch "$CMDLINE_URL" "$DL/cmdline-tools.zip" sha1 "$CMDLINE_SHA1"
  rm -rf "$DL/cmdline-tmp" && mkdir -p "$DL/cmdline-tmp" "$ANDROID_HOME/cmdline-tools"
  python3 -I -c 'import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$DL/cmdline-tools.zip" "$DL/cmdline-tmp"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest" && mv "$DL/cmdline-tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  chmod +x "$ANDROID_HOME/cmdline-tools/latest/bin/"*
  rm -rf "$DL/cmdline-tmp"
fi

# 3. SDK licences: reuse the ones already accepted in the Windows Android Studio install.
if [ ! -d "$ANDROID_HOME/licenses" ]; then
  [ -d "$WIN_SDK/licenses" ] || { echo "No accepted licences found at $WIN_SDK/licenses. Accept them in Android Studio first." >&2; exit 1; }
  cp -r "$WIN_SDK/licenses" "$ANDROID_HOME/licenses"
fi

# 4. SDK packages (the Android CLI checks their checksums itself)
android --sdk="$ANDROID_HOME" sdk install "${SDK_PACKAGES[@]}"

# 5. Gradle (only to create the project's Gradle wrapper; builds then use ./gradlew)
if [ ! -x "$UMIP7_TOOLS/gradle/bin/gradle" ]; then
  fetch "https://services.gradle.org/distributions/gradle-$GRADLE_VERSION-bin.zip" "$DL/gradle.zip" sha256 "$GRADLE_SHA256"
  rm -rf "$DL/gradle-tmp" && mkdir -p "$DL/gradle-tmp"
  python3 -I -c 'import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$DL/gradle.zip" "$DL/gradle-tmp"
  rm -rf "$UMIP7_TOOLS/gradle" && mv "$DL/gradle-tmp/gradle-$GRADLE_VERSION" "$UMIP7_TOOLS/gradle"
  chmod +x "$UMIP7_TOOLS/gradle/bin/gradle"
  rm -rf "$DL/gradle-tmp"
fi

# 6. llama.cpp source, compiled into the app by the NDK (android/app/src/main/cpp/CMakeLists.txt)
LLAMA_TAG='b13435'
LLAMA_SHA256='e92b04d3a92f10f6728884f21d8787a417344e7d4b7874796e338f9de57bc0c7'
if [ "$(cat "$UMIP7_TOOLS/llama-src/.tag" 2>/dev/null)" != "$LLAMA_TAG" ]; then
  fetch "https://github.com/ggml-org/llama.cpp/archive/refs/tags/$LLAMA_TAG.tar.gz" "$DL/llama-$LLAMA_TAG.tar.gz" sha256 "$LLAMA_SHA256"
  rm -rf "$UMIP7_TOOLS/llama-src" && mkdir -p "$UMIP7_TOOLS/llama-src"
  tar -xzf "$DL/llama-$LLAMA_TAG.tar.gz" -C "$UMIP7_TOOLS/llama-src" --strip-components 1
  echo "$LLAMA_TAG" > "$UMIP7_TOOLS/llama-src/.tag"
fi

echo
java -version 2>&1 | head -1
echo "llama.cpp $(cat "$UMIP7_TOOLS/llama-src/.tag")"
android --sdk="$ANDROID_HOME" sdk list
gradle --version 2>/dev/null | grep -E '^Gradle' || true
echo "Toolchain ready in $UMIP7_TOOLS"
