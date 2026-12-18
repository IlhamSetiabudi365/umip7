// Creates the 4 GB test emulator "UMIP7_Local_4GB". It appears in Android Studio's Device Manager.
// Its data is stored next to this project (folder umip7-emulator), not on drive C.
// Needs the system image "Android 17 (API 37.0), Google Play, x86_64" from Android Studio's SDK Manager.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const NAME = 'UMIP7_Local_4GB';
const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const image = join('system-images', 'android-37.0', 'google_apis_playstore', 'x86_64');
const registry = join(process.env.ANDROID_AVD_HOME || join(homedir(), '.android', 'avd'), `${NAME}.ini`);
const folder = resolve('..', 'umip7-emulator', `${NAME}.avd`);

const config = {
  AvdId: NAME, 'PlayStore.enabled': 'true', 'abi.type': 'x86_64', 'avd.ini.displayname': 'UMIP7 Local 4GB', 'avd.ini.encoding': 'UTF-8',
  'disk.dataPartition.size': '8G', 'fastboot.forceColdBoot': 'no', 'fastboot.forceFastBoot': 'yes', 'hw.audioInput': 'yes', 'hw.battery': 'yes',
  'hw.cpu.arch': 'x86_64', 'hw.cpu.ncore': '6', 'hw.device.manufacturer': 'Generic', 'hw.device.name': 'medium_phone', 'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'auto',
  'hw.initialOrientation': 'portrait', 'hw.keyboard': 'yes', 'hw.lcd.density': '420', 'hw.lcd.height': '2400', 'hw.lcd.width': '1080', 'hw.mainKeys': 'no', 'hw.ramSize': '4096',
  'image.sysdir.1': `${image}\\`, 'sdcard.size': '64M', showDeviceFrame: 'yes', 'skin.dynamic': 'yes', 'tag.display': 'Google APIs PlayStore', 'tag.id': 'google_apis_playstore', target: 'android-37.0', 'vm.heapSize': '228',
};

try {
  if (process.platform !== 'win32') throw Error('Run this from Windows PowerShell, not from inside WSL.');
  if (existsSync(registry)) { console.log(`${NAME} already exists. Nothing changed.`); process.exit(0); }
  if (!existsSync(join(sdk, image))) throw Error(`System image not found: ${join(sdk, image)}\nInstall "Android 17 (API 37.0), Google Play, x86_64" in Android Studio > SDK Manager first.`);
  mkdirSync(folder, { recursive: true }); mkdirSync(join(registry, '..'), { recursive: true });
  writeFileSync(join(folder, 'config.ini'), Object.entries(config).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  writeFileSync(registry, `avd.ini.encoding=UTF-8\npath=${folder}\ntarget=android-37.0\n`);
  console.log(`Created ${NAME} (4 GB RAM, 6 cores).\nData folder: ${folder}`);
} catch (e) { console.error(e.message); process.exitCode = 1; }
