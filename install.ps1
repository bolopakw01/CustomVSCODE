param(
    [string]$VSCodeInstallDir,
    [string]$UserSettingsPath = (Join-Path $env:APPDATA "Code\User\settings.json"),
    [switch]$SkipSettings,
    [switch]$InstallExtensions,
    [switch]$NoAutoRepatch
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

function Strip-JsonComments {
    param([string]$Text)
    $lines = $Text -split "\r?\n"
    $kept = New-Object System.Collections.ArrayList
    foreach ($line in $lines) {
        if ($line -match '^\s*//') { continue }
        [void]$kept.Add($line)
    }
    $joined = ($kept.ToArray()) -join "`n"
    $joined = [regex]::Replace($joined, ',\s*([}\]])', '$1')
    return $joined
}

function Strip-WorkbenchInjections {
    param([string]$HtmlText)
    $out = [regex]::Replace($HtmlText, '(?s)\r?\n?<!-- MATCHA-ACID-START -->.*?<!-- MATCHA-ACID-END -->\r?\n?', "`r`n")
    $out = [regex]::Replace($out, '(?s)\r?\n?<!-- !! VSCODE-CUSTOM-CSS-SESSION-ID .*?<!-- !! VSCODE-CUSTOM-CSS-END !! -->\r?\n?', "`r`n")
    $out = [regex]::Replace($out, '(?s)\r?\n?<!-- !! VSCODE-CUSTOM-CSS-START !! -->.*?<!-- !! VSCODE-CUSTOM-CSS-END !! -->\r?\n?', "`r`n")
    return $out
}

function Patch-HtmlEntrypoint {
    param(
        [string]$TargetDir,
        [string]$HtmlFileName,
        [string]$BackupFileName,
        [string]$SrcCustomDir
    )

    Copy-Item -Path (Join-Path $SrcCustomDir "mac-window-controls.css") -Destination (Join-Path $TargetDir "mac-window-controls.css") -Force
    Copy-Item -Path (Join-Path $SrcCustomDir "chalkflow-bg.js") -Destination (Join-Path $TargetDir "chalkflow-bg.js") -Force
    Copy-Item -Path (Join-Path $SrcCustomDir "originkit-text-fx.js") -Destination (Join-Path $TargetDir "originkit-text-fx.js") -Force
    Copy-Item -Path (Join-Path $SrcCustomDir "neon-tab-border.js") -Destination (Join-Path $TargetDir "neon-tab-border.js") -Force
    Copy-Item -Path (Join-Path $SrcCustomDir "globe-chat-bg.js") -Destination (Join-Path $TargetDir "globe-chat-bg.js") -Force
    Copy-Item -Path (Join-Path $SrcCustomDir "explorer-tree-fx.js") -Destination (Join-Path $TargetDir "explorer-tree-fx.js") -Force

    $htmlPath = Join-Path $TargetDir $HtmlFileName
    $bakPath = Join-Path $TargetDir $BackupFileName

    if (-not (Test-Path $bakPath)) {
        $oldCustomCssBaks = $null
        if ($HtmlFileName -eq "workbench.html") {
            $oldCustomCssBaks = Get-ChildItem -Path $TargetDir -Filter "workbench.*.bak-custom-css" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
        }
        if ($oldCustomCssBaks) {
            $firstOldBak = $oldCustomCssBaks | Select-Object -First 1
            Copy-Item -Path $firstOldBak.FullName -Destination $bakPath -Force
            foreach ($oldBak in @($oldCustomCssBaks)) {
                Remove-Item -Path $oldBak.FullName -Force -ErrorAction SilentlyContinue
            }
        } else {
            $currentHtml = [System.IO.File]::ReadAllText($htmlPath, $utf8NoBom)
            $cleanHtml = Strip-WorkbenchInjections -HtmlText $currentHtml
            [System.IO.File]::WriteAllText($bakPath, $cleanHtml, $utf8NoBom)
        }
    }

    $baseHtml = [System.IO.File]::ReadAllText($bakPath, $utf8NoBom)
    $baseHtml = Strip-WorkbenchInjections -HtmlText $baseHtml
    if (-not $baseHtml.Contains("</head>")) {
        throw "Tag </head> tidak ditemukan pada $htmlPath"
    }

    $nl = "`r`n"
    $injectBlock = (
        "<!-- MATCHA-ACID-START -->" + $nl +
        '<link rel="stylesheet" href="./mac-window-controls.css">' + $nl +
        '<script src="./chalkflow-bg.js" defer></script>' + $nl +
        '<script src="./originkit-text-fx.js" defer></script>' + $nl +
        '<script src="./neon-tab-border.js" defer></script>' + $nl +
        '<script src="./globe-chat-bg.js" defer></script>' + $nl +
        '<script src="./explorer-tree-fx.js" defer></script>' + $nl +
        "<!-- MATCHA-ACID-END -->" + $nl +
        "</head>"
    )

    $patchedHtml = $baseHtml.Replace("</head>", $injectBlock)
    [System.IO.File]::WriteAllText($htmlPath, $patchedHtml, $utf8NoBom)
}

Write-Host "=== Matcha Acid CustomVSCODE Installer (Standalone) ===" -ForegroundColor Green

$repoRoot = $PSScriptRoot
$srcThemeDir = Join-Path $repoRoot "theme-matcha-acid"
$srcCustomDir = Join-Path $repoRoot "custom"
$srcSettingsPath = Join-Path $repoRoot "settings.json"

if (-not (Test-Path $srcThemeDir)) { throw "Folder theme-matcha-acid tidak ditemukan: $srcThemeDir" }
if (-not (Test-Path $srcCustomDir)) { throw "Folder custom tidak ditemukan: $srcCustomDir" }

# 1. Install Matcha Acid theme & icon theme extension
$vscextRoot = Join-Path $env:USERPROFILE ".vscode\extensions"
if (-not (Test-Path $vscextRoot)) {
    New-Item -ItemType Directory -Path $vscextRoot -Force | Out-Null
}

$dstThemeDir = Join-Path $vscextRoot "local.theme-matcha-acid-1.0.0"
if (Test-Path $dstThemeDir) {
    Remove-Item -Path $dstThemeDir -Recurse -Force
}
Copy-Item -Path $srcThemeDir -Destination $dstThemeDir -Recurse -Force

$extJsonPath = Join-Path $vscextRoot "extensions.json"
$extList = New-Object System.Collections.ArrayList
if (Test-Path $extJsonPath) {
    $extBakPath = "$extJsonPath.bak-before-matcha"
    if (-not (Test-Path $extBakPath)) {
        Copy-Item -Path $extJsonPath -Destination $extBakPath -Force
    }
    $extRaw = [System.IO.File]::ReadAllText($extJsonPath, $utf8NoBom)
    if ($extRaw -and $extRaw.Trim().Length -gt 0) {
        $parsedExt = $extRaw | ConvertFrom-Json
        foreach ($item in @($parsedExt)) {
            if ($null -eq $item) { continue }
            if ($item.identifier -and $item.identifier.id -eq "local.theme-matcha-acid") { continue }
            [void]$extList.Add($item)
        }
    }
}

$normalizedExtDir = $dstThemeDir -replace '\\', '/'
if ($normalizedExtDir -match '^([A-Za-z]):(.*)$') {
    $extUriPath = "/" + $Matches[1].ToLower() + ":" + $Matches[2]
} else {
    $extUriPath = "/" + $normalizedExtDir.TrimStart('/')
}

$epochMs = [int64](([datetime]::UtcNow - [datetime]'1970-01-01T00:00:00Z').TotalMilliseconds)
$matchaEntry = [ordered]@{
    identifier = [ordered]@{ id = "local.theme-matcha-acid" }
    version = "1.0.0"
    location = [ordered]@{
        '$mid' = 1
        path = $extUriPath
        scheme = "file"
    }
    relativeLocation = "local.theme-matcha-acid-1.0.0"
    metadata = [ordered]@{
        installedTimestamp = $epochMs
        source = "vsix"
        pinned = $false
        updated = $false
        private = $false
        isPreReleaseVersion = $false
        hasPreReleaseVersion = $false
    }
}
[void]$extList.Add($matchaEntry)
$extOutJson = ConvertTo-Json -InputObject $extList.ToArray() -Depth 20 -Compress
[System.IO.File]::WriteAllText($extJsonPath, $extOutJson, $utf8NoBom)
Write-Host "[1/3] Theme & Icon Theme terpasang ke $dstThemeDir" -ForegroundColor Cyan

# 2. Copy CSS/JS & patch SEMUA folder workbench.html (+ sessions.html bila ada) secara standalone
$workbenchDirs = Find-WorkbenchDirs -OverrideDir $VSCodeInstallDir
$patchedCount = 0
foreach ($workbenchDir in $workbenchDirs) {
    try {
        Patch-HtmlEntrypoint -TargetDir $workbenchDir -HtmlFileName "workbench.html" -BackupFileName "workbench.html.bak-matcha-acid" -SrcCustomDir $srcCustomDir

        $vsOutDir = Split-Path -Path (Split-Path -Path (Split-Path -Path $workbenchDir -Parent) -Parent) -Parent
        $sessionsDir = Join-Path $vsOutDir "sessions\electron-browser"
        if (Test-Path (Join-Path $sessionsDir "sessions.html")) {
            Patch-HtmlEntrypoint -TargetDir $sessionsDir -HtmlFileName "sessions.html" -BackupFileName "sessions.html.bak-matcha-acid" -SrcCustomDir $srcCustomDir
            Write-Host "[2/3] CSS & JS standalone terpasang di $workbenchDir dan $sessionsDir" -ForegroundColor Cyan
        } else {
            Write-Host "[2/3] CSS & JS standalone terpasang di $workbenchDir" -ForegroundColor Cyan
        }
        $patchedCount++
    } catch {
        Write-Warning "Melewati folder tanpa izin tulis: $workbenchDir ($($_.Exception.Message))"
    }
}
if ($patchedCount -eq 0) {
    throw "Gagal mem-patch semua folder VS Code (izin ditolak). Jalankan PowerShell sebagai Administrator bila VS Code diinstal mode System/Admin."
}

# Bersihkan sisa CSS lama di Code\User bila ada
$legacyUserCss = Join-Path $env:APPDATA "Code\User\mac-window-controls.css"
if (Test-Path $legacyUserCss) {
    Remove-Item -Path $legacyUserCss -Force
}

# 3. Merge settings.json
if (-not $SkipSettings) {
    $settingsParent = Split-Path -Path $UserSettingsPath -Parent
    if (-not (Test-Path $settingsParent)) {
        New-Item -ItemType Directory -Path $settingsParent -Force | Out-Null
    }

    $userObj = New-Object PSObject
    if (Test-Path $UserSettingsPath) {
        $settingsBak = "$UserSettingsPath.bak-before-matcha"
        if (-not (Test-Path $settingsBak)) {
            Copy-Item -Path $UserSettingsPath -Destination $settingsBak -Force
        }
        $rawUser = [System.IO.File]::ReadAllText($UserSettingsPath, $utf8NoBom)
        if ($rawUser -and $rawUser.Trim().Length -gt 0) {
            $cleanUser = Strip-JsonComments -Text $rawUser
            if ($cleanUser.Trim().Length -gt 0) {
                $userObj = $cleanUser | ConvertFrom-Json
            }
        }
    }

    $repoSettingsRaw = [System.IO.File]::ReadAllText($srcSettingsPath, $utf8NoBom)
    $repoSettingsObj = $repoSettingsRaw | ConvertFrom-Json

    foreach ($prop in $repoSettingsObj.PSObject.Properties) {
        $userObj | Add-Member -NotePropertyName $prop.Name -NotePropertyValue $prop.Value -Force
    }

    # Hapus ketergantungan vscode_custom_css.imports bila masih ada
    if ($userObj.PSObject.Properties["vscode_custom_css.imports"]) {
        $userObj.PSObject.Properties.Remove("vscode_custom_css.imports")
    }

    # Hapus workbench.colorCustomizations lama hanya jika nilainya masih konfigurasi BKW lama
    $ccProp = $userObj.PSObject.Properties["workbench.colorCustomizations"]
    if ($ccProp -and $ccProp.Value) {
        $cc = $ccProp.Value
        $tabsBg = $null
        $tabBorder = $null
        if ($cc.PSObject.Properties["editorGroupHeader.tabsBackground"]) {
            $tabsBg = $cc."editorGroupHeader.tabsBackground"
        }
        if ($cc.PSObject.Properties["tab.border"]) {
            $tabBorder = $cc."tab.border"
        }
        if ($tabsBg -eq "#202020" -and $tabBorder -eq "#282828" -and @($cc.PSObject.Properties).Count -le 2) {
            $userObj.PSObject.Properties.Remove("workbench.colorCustomizations")
        }
    }

    $outSettingsJson = ConvertTo-Json -InputObject $userObj -Depth 10
    [System.IO.File]::WriteAllText($UserSettingsPath, $outSettingsJson + "`r`n", $utf8NoBom)
    Write-Host "[3/3] Settings berhasil di-merge ke $UserSettingsPath" -ForegroundColor Cyan
} else {
    Write-Host "[3/3] SkipSettings aktif - settings.json tidak diubah." -ForegroundColor Yellow
}

# 4. Auto-repatch task agar patch otomatis diterapkan ulang setelah VS Code auto-update
if (-not $NoAutoRepatch) {
    $vbsPath = Join-Path $repoRoot "auto-repatch.vbs"
    if (Test-Path $vbsPath) {
        try {
            $taskName = "MatchaAcidVSCodeAutoPatch"
            $taskCmd = 'wscript.exe "' + $vbsPath + '"'
            & schtasks.exe /Create /F /TN $taskName /SC MINUTE /MO 5 /TR $taskCmd 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) {
                Write-Host "[4/4] Auto-repatch terdaftar (Task Scheduler '$taskName', cek otomatis tiap 5 menit tanpa jendela)." -ForegroundColor Cyan
            }
        } catch {
            Write-Warning "Auto-repatch tidak dapat didaftarkan otomatis: $($_.Exception.Message)"
        }
    }
}

# 5. Optional recommended extensions (tanpa Custom CSS/JS Loader)
if ($InstallExtensions) {
    $codeCli = Get-Command code -ErrorAction SilentlyContinue
    if ($codeCli) {
        $recExts = @(
            "usernamehw.errorlens",
            "aaron-bond.better-comments"
        )
        foreach ($extId in $recExts) {
            Write-Host "Memasang ekstensi $extId..." -ForegroundColor DarkCyan
            & code --install-extension $extId | Out-Null
        }
    } else {
        Write-Host "CLI 'code' tidak ditemukan di PATH; lewati instalasi ekstensi tambahan." -ForegroundColor Yellow
    }
}

Write-Host ""
$runningCode = Get-Process -Name "Code" -ErrorAction SilentlyContinue
if ($runningCode) {
    Write-Host "PERHATIAN: VS Code masih berjalan! Tutup SEMUA jendela VS Code lalu buka kembali (atau tekan Ctrl+Shift+P -> Developer: Reload Window) agar patch HTML aktif." -ForegroundColor Yellow
} else {
    Write-Host "Selesai! Silakan buka VS Code Anda." -ForegroundColor Green
}
Write-Host "Catatan: Jika muncul banner 'Your Code installation appears to be corrupt', klik ikon gear -> Don't Show Again." -ForegroundColor Gray
