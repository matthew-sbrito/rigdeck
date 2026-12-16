param([string]$Url, [string]$Browser, [int]$ParentPid)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class DeckWin {
    [StructLayout(LayoutKind.Sequential)]
    public struct MSG {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }
    [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
    [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
    [DllImport("user32.dll")] public static extern bool PeekMessage(out MSG msg, IntPtr hWnd, uint filterMin, uint filterMax, uint remove);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string className, string windowName);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern uint MsgWaitForMultipleObjects(uint count, IntPtr[] handles, bool waitAll, uint milliseconds, uint wakeMask);
}
'@

function Raise-Deck([IntPtr]$h) {
    [DeckWin]::ShowWindow($h, 5) | Out-Null
    [DeckWin]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 0x0003) | Out-Null
    [DeckWin]::SetForegroundWindow($h) | Out-Null
}

function Toggle-Deck {
    $h = [DeckWin]::FindWindow([NullString]::Value, 'RigDeck')
    if ($h -ne [IntPtr]::Zero) {
        if ([DeckWin]::IsWindowVisible($h) -and [DeckWin]::GetForegroundWindow() -eq $h) {
            [DeckWin]::ShowWindow($h, 0) | Out-Null
        } else {
            Raise-Deck $h
        }
        return
    }
    Start-Process $Browser "--app=$Url --window-size=560,380"
    for ($i = 0; $i -lt 50; $i++) {
        Start-Sleep -Milliseconds 200
        $h = [DeckWin]::FindWindow([NullString]::Value, 'RigDeck')
        if ($h -ne [IntPtr]::Zero) {
            Raise-Deck $h
            return
        }
    }
}

if (-not [DeckWin]::RegisterHotKey([IntPtr]::Zero, 1, 0x4003, 0x44)) {
    [Console]::Error.WriteLine('atalho Ctrl+Alt+D ocupado')
    exit 1
}

$parent = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
if (-not $parent) {
    [DeckWin]::UnregisterHotKey([IntPtr]::Zero, 1) | Out-Null
    exit 0
}
$waitHandles = [IntPtr[]]@($parent.Handle)
$msg = New-Object 'DeckWin+MSG'
while ($true) {
    $woke = [DeckWin]::MsgWaitForMultipleObjects(1, $waitHandles, $false, [uint32]::MaxValue, 0x04FF)
    if ($woke -ne 1) {
        [DeckWin]::UnregisterHotKey([IntPtr]::Zero, 1) | Out-Null
        exit 0
    }
    while ([DeckWin]::PeekMessage([ref]$msg, [IntPtr]::Zero, 0, 0, 1)) {
        if ($msg.message -eq 0x0312) { Toggle-Deck }
    }
}
