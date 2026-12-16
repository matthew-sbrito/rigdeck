# Abre a Ferramenta de Captura (recorte de area). Sem ela, salva um PNG de todos os monitores.
if (Test-Path 'Registry::HKEY_CLASSES_ROOT\ms-screenclip') {
    try {
        Start-Process 'ms-screenclip:'
        @{ ok = $true; snip = $true } | ConvertTo-Json -Compress
        return
    } catch {}
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
if (-not ('Win.ShotDpi' -as [type])) {
    Add-Type -Namespace Win -Name ShotDpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
}
[Win.ShotDpi]::SetProcessDPIAware() | Out-Null

try {
    $dir = Join-Path ([Environment]::GetFolderPath('MyPictures')) 'Screenshots'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $path = Join-Path $dir ("RigDeck {0}.png" -f (Get-Date -Format 'yyyy-MM-dd HH-mm-ss-fff'))
    $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.CopyFromScreen($bounds.X, $bounds.Y, 0, 0, $bitmap.Size)
    $graphics.Dispose()
    $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    try { [System.Windows.Forms.Clipboard]::SetImage($bitmap) } catch {}
    $bitmap.Dispose()
    @{ ok = $true; path = $path } | ConvertTo-Json -Compress
} catch {
    @{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
