param(
    [ValidatePattern('^[a-zA-Z0-9_]{1,16}$')]
    [string]$Owner = 'lol',
    [string]$Archive
)
$ErrorActionPreference = 'Stop'
$game = Join-Path $PSScriptRoot 'Alex-1.18.2'
$mods = Join-Path $game 'mods'
$config = Join-Path $game 'altoclef'
$expected = '3C757914F179784E067721657E2FDDD917AEF658553337EA017523492FD2CF51'
if (!$Archive) {
    $Archive = Join-Path $env:TEMP 'blockmates-altoclef-0.4.1a.zip'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/gaucho-matrero/altoclef/releases/download/v0.4.1/altoclef_release-0.4.1a.zip' -OutFile $Archive
}
if ((Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash -ne $expected) {
    throw 'Unexpected release archive. Check the upstream release before continuing.'
}
New-Item -ItemType Directory -Force -Path $mods,$config | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $Archive).Path)
try {
    foreach ($name in 'altoclef-0.4.0.jar','baritone-unoptimized-fabric-1.18.2.jar') {
        $entry = $zip.GetEntry("altoclef release/$name")
        if (!$entry) { throw "Missing $name" }
        $dest = Join-Path $mods $name
        if (!(Test-Path -LiteralPath $dest)) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest)
        }
    }
} finally { $zip.Dispose() }
$whitelist = Join-Path $config 'altoclef_butler_whitelist.txt'
if (!(Test-Path -LiteralPath $whitelist)) {
    Set-Content -LiteralPath $whitelist -Value $Owner -Encoding ASCII
} elseif ($Owner -notin (Get-Content -LiteralPath $whitelist)) {
    Write-Warning "Check the existing owner list at $whitelist"
}
Write-Output "Select this game directory for the Fabric 1.18.2 bot: $game"
