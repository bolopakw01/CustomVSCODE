param(
    [string]$VSCodeInstallDir,
    [switch]$RemoveTheme
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Find-WorkbenchDirs {
    param([string]$OverrideDir)

    $roots = New-Object System.Collections.ArrayList
    if ($OverrideDir) {
        [void]$roots.Add($OverrideDir)
    } else {
        if ($env:LOCALAPPDATA) { [void]$roots.Add((Join-Path $env:LOCALAPPDATA "Programs\Microsoft VS Code")) }
        if ($env:ProgramFiles) { [void]$roots.Add((Join-Path $env:ProgramFiles "Microsoft VS Code")) }
        if (${env:ProgramFiles(x86)}) { [void]$roots.Add((Join-Path ${env:ProgramFiles(x86)} "Microsoft VS Code")) }
    }

    $dirs = New-Object System.Collections.ArrayList
    $seen = @{}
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
            if ($found) {
                foreach ($f in @($found)) {
                    if (-not $seen.ContainsKey($f.DirectoryName)) {
                        $seen[$f.DirectoryName] = $true
                        [void]$dirs.Add($f.DirectoryName)
                    }
                }
            }
        }
    }

    if ($dirs.Count -eq 0) {
        throw "Folder instalasi VS Code (workbench.html) tidak ditemukan. Gunakan parameter -VSCodeInstallDir."
    }

    $ordered = $dirs.ToArray() | Sort-Object { (Get-Item $_).LastWriteTime } -Descending
    return @($ordered)
}

function Strip-WorkbenchInjections {
    param([string]$HtmlText)
    $out = [regex]::Replace($HtmlText, '(?s)\r?\n?<!-- MATCHA-ACID-START -->.*?<!-- MATCHA-ACID-END -->\r?\n?', "`r`n")
    $out = [regex]::Replace($out, '(?s)\r?\n?<!-- !! VSCODE-CUSTOM-CSS-SESSION-ID .*?<!-- !! VSCODE-CUSTOM-CSS-END !! -->\r?\n?', "`r`n")
    $out = [regex]::Replace($out, '(?s)\r?\n?<!-- !! VSCODE-CUSTOM-CSS-START !! -->.*?<!-- !! VSCODE-CUSTOM-CSS-END !! -->\r?\n?', "`r`n")
    return $out
}

function Restore-HtmlEntrypoint {
    param(
        [string]$TargetDir,
        [string]$HtmlFileName,
        [string]$BackupFileName
    )

    $htmlPath = Join-Path $TargetDir $HtmlFileName
    if (-not (Test-Path $htmlPath)) { return }

    $bakPath = Join-Path $TargetDir $BackupFileName
    $oldCustomCssBaks = $null
    if ($HtmlFileName -eq "workbench.html") {
        $oldCustomCssBaks = Get-ChildItem -Path $TargetDir -Filter "workbench.*.bak-custom-css" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
    }

    if (Test-Path $bakPath) {
        Copy-Item -Path $bakPath -Destination $htmlPath -Force
        Remove-Item -Path $bakPath -Force -ErrorAction SilentlyContinue
        foreach ($b in @($oldCustomCssBaks)) {
            Remove-Item -Path $b.FullName -Force -ErrorAction SilentlyContinue
        }
        Write-Host "$HtmlFileName dipulihkan dari backup." -ForegroundColor Cyan
    } elseif ($oldCustomCssBaks) {
        $bakFile = $oldCustomCssBaks | Select-Object -First 1
        Copy-Item -Path $bakFile.FullName -Destination $htmlPath -Force
        foreach ($b in @($oldCustomCssBaks)) {
            Remove-Item -Path $b.FullName -Force -ErrorAction SilentlyContinue
        }
        Write-Host "$HtmlFileName dipulihkan dari backup." -ForegroundColor Cyan
    } else {
        $html = [System.IO.File]::ReadAllText($htmlPath, $utf8NoBom)
        $cleaned = Strip-WorkbenchInjections -HtmlText $html
        [System.IO.File]::WriteAllText($htmlPath, $cleaned, $utf8NoBom)
        Write-Host "Tag custom CSS/JS dihapus dari $HtmlFileName." -ForegroundColor Cyan
    }

    foreach ($f in @("mac-window-controls.css", "chalkflow-bg.js", "originkit-text-fx.js", "neon-tab-border.js", "globe-chat-bg.js", "explorer-tree-fx.js")) {
        $p = Join-Path $TargetDir $f
        if (Test-Path $p) {
            Remove-Item -Path $p -Force
        }
    }
}

Write-Host "=== Matcha Acid CustomVSCODE Uninstaller ===" -ForegroundColor Yellow

$workbenchDirs = Find-WorkbenchDirs -OverrideDir $VSCodeInstallDir
foreach ($workbenchDir in $workbenchDirs) {
    try {
        Restore-HtmlEntrypoint -TargetDir $workbenchDir -HtmlFileName "workbench.html" -BackupFileName "workbench.html.bak-matcha-acid"

        $vsOutDir = Split-Path -Path (Split-Path -Path (Split-Path -Path $workbenchDir -Parent) -Parent) -Parent
        $sessionsDir = Join-Path $vsOutDir "sessions\electron-browser"
        if (Test-Path (Join-Path $sessionsDir "sessions.html")) {
            Restore-HtmlEntrypoint -TargetDir $sessionsDir -HtmlFileName "sessions.html" -BackupFileName "sessions.html.bak-matcha-acid"
        }
    } catch {
        Write-Warning "Melewati folder tanpa izin tulis: $workbenchDir ($($_.Exception.Message))"
    }
}

$legacyUserCss = Join-Path $env:APPDATA "Code\User\mac-window-controls.css"
if (Test-Path $legacyUserCss) {
    Remove-Item -Path $legacyUserCss -Force
}

& schtasks.exe /Delete /F /TN "MatchaAcidVSCodeAutoPatch" 2>$null | Out-Null

if ($RemoveTheme) {
    $vscextRoot = Join-Path $env:USERPROFILE ".vscode\extensions"
    $themeDir = Join-Path $vscextRoot "local.theme-matcha-acid-1.0.0"
    if (Test-Path $themeDir) {
        Remove-Item -Path $themeDir -Recurse -Force
    }
    $extJsonPath = Join-Path $vscextRoot "extensions.json"
    if (Test-Path $extJsonPath) {
        $extRaw = [System.IO.File]::ReadAllText($extJsonPath, $utf8NoBom)
        if ($extRaw -and $extRaw.Trim().Length -gt 0) {
            $parsedExt = $extRaw | ConvertFrom-Json
            $extList = New-Object System.Collections.ArrayList
            foreach ($item in @($parsedExt)) {
                if ($null -eq $item) { continue }
                if ($item.identifier -and $item.identifier.id -eq "local.theme-matcha-acid") { continue }
                [void]$extList.Add($item)
            }
            $extOutJson = ConvertTo-Json -InputObject $extList.ToArray() -Depth 20 -Compress
            [System.IO.File]::WriteAllText($extJsonPath, $extOutJson, $utf8NoBom)
        }
    }
    Write-Host "Theme Matcha Acid dihapus dari .vscode/extensions." -ForegroundColor Cyan
}

Write-Host "Uninstall selesai. Silakan restart VS Code." -ForegroundColor Green
