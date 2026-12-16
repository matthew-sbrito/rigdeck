# Logo de app da Microsoft Store (ex: Teams), lido do manifesto do pacote. Saida: PNG em base64.
param([Parameter(Mandatory)][string]$Path)

$family, $appId = ($Path -replace '^shell:AppsFolder\\', '') -split '!', 2
$package = Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq $family } | Select-Object -First 1
if (-not $package) { exit 1 }

$manifest = Get-AppxPackageManifest $package
$app = @($manifest.Package.Applications.Application) | Where-Object { $_.Id -eq $appId } | Select-Object -First 1
if (-not $app) { exit 1 }

# o manifesto aponta "Logo.png", mas em disco ficam as variantes Logo.scale-200.png, Logo.targetsize-256.png...
foreach ($logo in @($app.VisualElements.Square44x44Logo, $app.VisualElements.Square150x150Logo)) {
    if (-not $logo) { continue }
    $folder = Join-Path $package.InstallLocation (Split-Path $logo)
    $base = [System.IO.Path]::GetFileNameWithoutExtension($logo)
    $files = Get-ChildItem -Path $folder -Filter "$base*.png" -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notmatch 'contrast-' }
    # prefere o icone sem fundo; entre eles, o maior
    $best = $files | Sort-Object @{ Expression = { $_.Name -match 'altform-unplated' }; Descending = $true }, @{ Expression = 'Length'; Descending = $true } | Select-Object -First 1
    if ($best) {
        [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($best.FullName))
        exit 0
    }
}
exit 1
