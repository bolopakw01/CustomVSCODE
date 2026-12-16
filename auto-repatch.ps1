param(
    [string]$VSCodeInstallDir
)

$ErrorActionPreference = "SilentlyContinue"

$roots = New-Object System.Collections.ArrayList
if ($VSCodeInstallDir) {
    [void]$roots.Add($VSCodeInstallDir)
} else {
    if ($env:LOCALAPPDATA) { [void]$roots.Add((Join-Path $env:LOCALAPPDATA "Programs\Microsoft VS Code")) }
    if ($env:ProgramFiles) { [void]$roots.Add((Join-Path $env:ProgramFiles "Microsoft VS Code")) }
    if (${env:ProgramFiles(x86)}) { [void]$roots.Add((Join-Path ${env:ProgramFiles(x86)} "Microsoft VS Code")) }
}

$needsPatch = $false
foreach ($root in $roots) {
    if (-not (Test-Path $root)) { continue }
    $patterns = @(
        (Join-Path $root "*\resources\app\out\vs\code\electron-browser\workbench\workbench.html"),
        (Join-Path $root "*\resources\app\out\vs\code\electron-sandbox\workbench\workbench.html"),
        (Join-Path $root "resources\app\out\vs\code\electron-browser\workbench\workbench.html"),
        (Join-Path $root "resources\app\out\vs\code\electron-sandbox\workbench\workbench.html")
    )
    foreach ($pat in $patterns) {
        $found = Get-Item -Path $pat -ErrorAction SilentlyContinue
        foreach ($f in @($found)) {
            if (-not $f) { continue }
            $raw = [System.IO.File]::ReadAllText($f.FullName)
            if ($raw -notmatch "MATCHA-ACID-START") {
                # Quick writability test so read-only leftover admin folders don't trigger repeated runs
                $probe = Join-Path $f.DirectoryName ".matcha-write-probe"
                try {
                    [System.IO.File]::WriteAllText($probe, "")
                    Remove-Item -Path $probe -Force -ErrorAction SilentlyContinue
                    $needsPatch = $true
                    break
                } catch {}
            }
        }
        if ($needsPatch) { break }
    }
    if ($needsPatch) { break }
}

if ($needsPatch) {
    $installScript = Join-Path $PSScriptRoot "install.ps1"
    if (Test-Path $installScript) {
        if ($VSCodeInstallDir) {
            & $installScript -SkipSettings -NoAutoRepatch -VSCodeInstallDir $VSCodeInstallDir | Out-Null
        } else {
            & $installScript -SkipSettings -NoAutoRepatch | Out-Null
        }
    }
}
