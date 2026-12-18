# Source this file: source scripts/android/env.sh
# Points the shell at the project's own Linux toolchain in tools/ (made by setup-toolchain.sh).
_umip7_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export UMIP7_TOOLS="$_umip7_root/tools"
export JAVA_HOME="$UMIP7_TOOLS/jdk"
export ANDROID_HOME="$UMIP7_TOOLS/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export GRADLE_USER_HOME="$UMIP7_TOOLS/gradle-home"
# Android tools (android CLI, Gradle's debug keystore) keep their settings here, not in ~/.android.
export ANDROID_USER_HOME="$UMIP7_TOOLS/android-user-home"
# The emulator runs on Windows, so use the Windows adb.exe to talk to it.
export WIN_SDK="${WIN_SDK:-/mnt/c/Users/Ilham365/AppData/Local/Android/Sdk}"
export ADB="${ADB:-$WIN_SDK/platform-tools/adb.exe}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$UMIP7_TOOLS/gradle/bin:$PATH"
unset _umip7_root
