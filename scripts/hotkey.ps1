Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class UMIP7Hotkey {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x; public int y; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public POINT pt; public uint lPrivate; }
  [DllImport("user32.dll", SetLastError=true)] public static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
  [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr hwnd,int id);
  [DllImport("user32.dll")] public static extern int GetMessage(out MSG msg,IntPtr hwnd,uint min,uint max);
}
'@
if (-not [UMIP7Hotkey]::RegisterHotKey([IntPtr]::Zero,71,0x4003,0x1B)) { Write-Output 'UNAVAILABLE'; exit 1 }
Write-Output 'READY'
try {
  $message = New-Object UMIP7Hotkey+MSG
  while ([UMIP7Hotkey]::GetMessage([ref]$message,[IntPtr]::Zero,0,0) -gt 0) {
    if ($message.message -eq 0x0312) { Write-Output 'STOP' }
  }
} finally { [void][UMIP7Hotkey]::UnregisterHotKey([IntPtr]::Zero,71) }
