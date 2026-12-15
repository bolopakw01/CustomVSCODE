param(
    [string]$VSCodeInstallDir,
    [string]$UserSettingsPath = (Join-Path $env:APPDATA "Code\User\settings.json"),
    [switch]$SkipSettings,
    [switch]$InstallExtensions
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Find-WorkbenchDir {
    param([string]$OverrideDir)

    $roots = New-Object System.Collections.ArrayList
    if ($OverrideDir) {
        [void]$roots.Add($OverrideDir)
    } else {
        if ($env:LOCALAPPDATA) { [void]$roots.Add((Join-Path $env:LOCALAPPDATA "Programs\Microsoft VS Code")) }
        if ($env:ProgramFiles) { [void]$roots.Add((Join-Path $env:ProgramFiles "Microsoft VS Code")) }
        if (${env:ProgramFiles(x86)}) { [void]$roots.Add((Join-Path ${env:ProgramFiles(x86)} "Microsoft VS Code")) }
    }

    $candidates = New-Object System.Collections.ArrayList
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
                    [void]$candidates.Add($f)
                }
            }
        }
    }

    if ($candidates.Count -eq 0) {
        throw "Folder instalasi VS Code (workbench.html) tidak ditemukan. Gunakan parameter -VSCodeInstallDir."
    }

    $latest = $candidates | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    return $latest.DirectoryName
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

Write-Host "=== Matcha Acid CustomVSCODE Installer ===" -ForegroundColor Green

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

# 2. Copy CSS/JS & patch workbench.html (idempotent)
$vscUserDir = Join-Path $env:APPDATA "Code\User"
if (-not (Test-Path $vscUserDir)) {
    New-Item -ItemType Directory -Path $vscUserDir -Force | Out-Null
}

$srcCssPath = Join-Path $srcCustomDir "mac-window-controls.css"
$dstCssPath = Join-Path $vscUserDir "mac-window-controls.css"
Copy-Item -Path $srcCssPath -Destination $dstCssPath -Force

$workbenchDir = Find-WorkbenchDir -OverrideDir $VSCodeInstallDir
Copy-Item -Path (Join-Path $srcCustomDir "chalkflow-bg.js") -Destination (Join-Path $workbenchDir "chalkflow-bg.js") -Force
Copy-Item -Path (Join-Path $srcCustomDir "originkit-text-fx.js") -Destination (Join-Path $workbenchDir "originkit-text-fx.js") -Force

$wbHtmlPath = Join-Path $workbenchDir "workbench.html"
$html = [System.IO.File]::ReadAllText($wbHtmlPath, $utf8NoBom)
if (-not $html.Contains("</head>")) {
    throw "Tag </head> tidak ditemukan pada $wbHtmlPath"
}

$sessionMatch = [regex]::Match($html, '<!-- !! VSCODE-CUSTOM-CSS-SESSION-ID ([0-9a-fA-F-]+) !! -->')
if ($sessionMatch.Success) {
    $uuid = $sessionMatch.Groups[1].Value
    $htmlClean = [regex]::Replace($html, '(?s)\r?\n?<!-- !! VSCODE-CUSTOM-CSS-SESSION-ID .*?<!-- !! VSCODE-CUSTOM-CSS-END !! -->\r?\n?', "`r`n")
    $bakPath = Join-Path $workbenchDir ("workbench." + $uuid + ".bak-custom-css")
    if (-not (Test-Path $bakPath)) {
        [System.IO.File]::WriteAllText($bakPath, $htmlClean, $utf8NoBom)
    }
    $html = $htmlClean
} else {
    $uuid = [guid]::NewGuid().ToString()
    $bakPath = Join-Path $workbenchDir ("workbench." + $uuid + ".bak-custom-css")
    Copy-Item -Path $wbHtmlPath -Destination $bakPath -Force
}

$cssContent = [System.IO.File]::ReadAllText($dstCssPath, $utf8NoBom)
$nl = "`r`n"
$injectBlock = (
    "<!-- !! VSCODE-CUSTOM-CSS-SESSION-ID $uuid !! -->" + $nl +
    "<!-- !! VSCODE-CUSTOM-CSS-START !! -->" + $nl +
    "<style>" + $nl +
    $cssContent + $nl +
    "</style>" + $nl +
    '<script src="./chalkflow-bg.js" defer></script>' + $nl +
    '<script src="./originkit-text-fx.js" defer></script>' + $nl +
    "<!-- !! VSCODE-CUSTOM-CSS-END !! -->" + $nl +
    "</head>"
)

$patchedHtml = $html.Replace("</head>", $injectBlock)
[System.IO.File]::WriteAllText($wbHtmlPath, $patchedHtml, $utf8NoBom)
Write-Host "[2/3] CSS & JS terpasang dan workbench.html di-patch ($workbenchDir)" -ForegroundColor Cyan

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

    $cssUrlPath = ($dstCssPath -replace '\\', '/') -replace ' ', '%20'
    $cssImportArr = @("file:///$cssUrlPath")
    $userObj | Add-Member -NotePropertyName "vscode_custom_css.imports" -NotePropertyValue $cssImportArr -Force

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

# 4. Optional recommended extensions
if ($InstallExtensions) {
    $codeCli = Get-Command code -ErrorAction SilentlyContinue
    if ($codeCli) {
        $recExts = @(
            "usernamehw.errorlens",
            "aaron-bond.better-comments",
            "be5invis.vscode-custom-css"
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
Write-Host "Selesai! Silakan buka atau restart VS Code Anda." -ForegroundColor Green
Write-Host "Catatan: Jika muncul banner 'Your Code installation appears to be corrupt', klik ikon gear -> Don't Show Again." -ForegroundColor Gray
