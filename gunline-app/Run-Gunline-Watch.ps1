$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Configuration = "Debug"
$PollSeconds = 1
$DebounceMilliseconds = 900
$SourceExtensions = @(".xaml", ".cs", ".csproj")
$MirrorExcludeDirs = @("bin", "obj", "logs", ".git", ".vs")

function Get-MachineName {
    $name = $env:COMPUTERNAME
    if ([string]::IsNullOrWhiteSpace($name)) {
        $name = [System.Environment]::MachineName
    }
    if ([string]::IsNullOrWhiteSpace($name)) {
        $name = "GunlineMachine"
    }
    return ($name -replace '[^A-Za-z0-9_.-]', '_')
}

function Get-LocalBuildRoot {
    $localAppData = $env:LOCALAPPDATA
    if ([string]::IsNullOrWhiteSpace($localAppData)) {
        $localAppData = Join-Path ([System.Environment]::GetFolderPath("LocalApplicationData")) ""
    }
    if ([string]::IsNullOrWhiteSpace($localAppData)) {
        $localAppData = Join-Path $env:TEMP "FDC"
    }
    return Join-Path $localAppData ("FDC\GunlineDev\" + (Get-MachineName))
}

function Get-LocalSourceRoot {
    return Join-Path (Get-LocalBuildRoot) "source"
}

function Get-ProjectPath {
    return Join-Path (Get-LocalSourceRoot) "src\Fdc.Gunline.App\Fdc.Gunline.App.csproj"
}

function Get-TargetFramework {
    $ProjectPath = Get-ProjectPath
    $projectText = Get-Content -LiteralPath $ProjectPath -Raw
    if ($projectText -match "<TargetFramework>([^<]+)</TargetFramework>") {
        return $Matches[1]
    }
    return "net10.0-windows"
}

function Get-AppExePath {
    $targetFramework = Get-TargetFramework
    $projectDir = Split-Path -Parent (Get-ProjectPath)
    $appExe = Join-Path $projectDir "bin\$Configuration\$targetFramework\Fdc.Gunline.App.exe"
    return $appExe
}

function Read-RequiredValue {
    param(
        [Parameter(Mandatory = $true)][string]$Prompt,
        [string]$DefaultValue = ""
    )

    if ([string]::IsNullOrWhiteSpace($DefaultValue)) {
        return Read-Host $Prompt
    }
    $value = Read-Host "$Prompt [$DefaultValue]"
    if ([string]::IsNullOrWhiteSpace($value)) {
        return $DefaultValue
    }
    return $value
}

function Read-PasswordPlainText {
    $secure = Read-Host "Gunline Password" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
}

function Get-RelativePath {
    param([Parameter(Mandatory = $true)][string]$FullName)

    if ($FullName.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $FullName.Substring($Root.Length).TrimStart([char[]]@('\', '/'))
    }
    return $FullName
}

function Get-SourceFiles {
    $files = Get-ChildItem -LiteralPath $Root -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object {
            $SourceExtensions -contains $_.Extension.ToLowerInvariant() -and
            $_.FullName -notmatch '[\\/](bin|obj|logs|\.git|\.vs)[\\/]'
        } |
        Sort-Object FullName
    return $files
}

function Sync-LocalSourceMirror {
    $sourceRoot = [System.IO.Path]::GetFullPath($Root)
    $localSourceRoot = Get-LocalSourceRoot
    New-Item -ItemType Directory -Path $localSourceRoot -Force | Out-Null

    $excludeArgs = @("/XD") + $MirrorExcludeDirs

    Write-Host "Syncing shared source to local mirror..." -ForegroundColor Cyan
    Write-Host "Shared source: $sourceRoot" -ForegroundColor DarkGray
    Write-Host "Local mirror: $localSourceRoot" -ForegroundColor DarkGray

    & robocopy $sourceRoot $localSourceRoot /MIR /FFT /R:2 /W:1 /NFL /NDL /NJH /NJS /NP @excludeArgs | Out-Null
    $exitCode = $LASTEXITCODE
    if ($exitCode -ge 8) {
        throw "robocopy failed with exit code $exitCode"
    }
    $global:LASTEXITCODE = 0
}

function Get-SourceSnapshot {
    $files = @(Get-SourceFiles)

    $parts = foreach ($file in $files) {
        $relativePath = Get-RelativePath -FullName $file.FullName
        $hash = try {
            (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
        }
        catch {
            "HASH_ERROR:$($_.Exception.Message)"
        }
        "$relativePath|$($file.LastWriteTimeUtc.Ticks)|$($file.Length)|$hash"
    }
    return [pscustomobject]@{
        Stamp = ($parts -join "`n")
        Lines = @($parts)
        Count = $files.Count
    }
}

function Get-ChangedSourceNames {
    param(
        [Parameter(Mandatory = $true)]$Previous,
        [Parameter(Mandatory = $true)]$Current
    )

    $previousByPath = @{}
    foreach ($line in $Previous.Lines) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        $path = ($line -split "\|", 2)[0]
        $previousByPath[$path] = $line
    }

    $currentByPath = @{}
    foreach ($line in $Current.Lines) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        $path = ($line -split "\|", 2)[0]
        $currentByPath[$path] = $line
    }

    $changed = New-Object System.Collections.Generic.List[string]
    foreach ($path in $currentByPath.Keys) {
        if (-not $previousByPath.ContainsKey($path)) {
            $changed.Add("$path (added)")
        }
        elseif ($previousByPath[$path] -ne $currentByPath[$path]) {
            $changed.Add($path)
        }
    }
    foreach ($path in $previousByPath.Keys) {
        if (-not $currentByPath.ContainsKey($path)) {
            $changed.Add("$path (removed)")
        }
    }

    return @($changed | Sort-Object)
}

function Build-GunlineApp {
    Sync-LocalSourceMirror
    $ProjectPath = Get-ProjectPath
    Write-Host ""
    Write-Host "Building FDC Gunline App..." -ForegroundColor Green
    Write-Host "Project: $ProjectPath" -ForegroundColor DarkGray
    Write-Host "Local workspace: $(Get-LocalSourceRoot)" -ForegroundColor DarkGray
    Stop-ExistingGunlineApps

    $buildArgs = @(
        "build",
        $ProjectPath,
        "--configuration",
        $Configuration,
        "--no-incremental"
    )

    & dotnet @buildArgs | ForEach-Object {
        Write-Host $_
    }
    if ($LASTEXITCODE -ne 0) {
        throw "dotnet build failed with exit code $LASTEXITCODE"
    }

    $appExe = Get-AppExePath
    if (-not (Test-Path $appExe)) {
        throw "Build output not found: $appExe"
    }
    return $appExe
}

function Stop-ProcessWithTimeout {
    param(
        [Parameter(Mandatory = $true)][System.Diagnostics.Process]$Process,
        [int]$GraceMilliseconds = 2500
    )

    if ($null -eq $Process -or $Process.HasExited) {
        return
    }

    try {
        $Process.CloseMainWindow() | Out-Null
        if (-not $Process.WaitForExit($GraceMilliseconds)) {
            Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue
            $Process.WaitForExit(1000) | Out-Null
        }
    }
    catch {
        Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue
    }
}

function Stop-ExistingGunlineApps {
    $running = @(Get-CimInstance Win32_Process -Filter "Name = 'Fdc.Gunline.App.exe'" -ErrorAction SilentlyContinue |
        Sort-Object ProcessId)

    foreach ($item in $running) {
        $process = Get-Process -Id $item.ProcessId -ErrorAction SilentlyContinue
        if ($null -eq $process) { continue }
        Write-Host "Stopping existing FDC Gunline App process $($process.Id) before build..." -ForegroundColor Yellow
        Stop-ProcessWithTimeout -Process $process
    }
}

function Start-GunlineApp {
    $appExe = Build-GunlineApp
    Write-Host ""
    Write-Host "Starting FDC Gunline App..." -ForegroundColor Green
    Write-Host "Exe: $appExe" -ForegroundColor DarkGray
    $process = Start-Process `
        -FilePath $appExe `
        -WorkingDirectory (Split-Path -Parent $appExe) `
        -PassThru
    return $process
}

function Stop-GunlineApp {
    param([System.Diagnostics.Process]$Process)

    if ($null -eq $Process -or $Process.HasExited) {
        return
    }

    Write-Host "Stopping FDC Gunline App..." -ForegroundColor Yellow
    Stop-ProcessWithTimeout -Process $Process -GraceMilliseconds 3000
}

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    Write-Error "dotnet command not found. Install .NET 10 SDK on this Windows machine first."
    exit 1
}

$sharedProjectPath = Join-Path $Root "src\Fdc.Gunline.App\Fdc.Gunline.App.csproj"
if (-not (Test-Path $sharedProjectPath)) {
    Write-Error "Project not found in shared source: $sharedProjectPath"
    exit 1
}

Write-Host "FDC Gunline Dev Watch" -ForegroundColor Cyan
Write-Host "Watching shared source: $Root" -ForegroundColor DarkGray
Write-Host "Building local mirror: $(Get-LocalSourceRoot)" -ForegroundColor DarkGray
Write-Host "This mode is for prototype development only." -ForegroundColor DarkYellow
Write-Host ""

$env:FDC_GUNLINE_DEV_MASTER_IP = Read-RequiredValue -Prompt "Master IP"
$env:FDC_GUNLINE_DEV_USERNAME = Read-RequiredValue -Prompt "Gunline ID"
$env:FDC_GUNLINE_DEV_PASSWORD = Read-PasswordPlainText

Write-Host ""
Write-Host "Watching source files: *.xaml, *.cs, *.csproj" -ForegroundColor Cyan
Write-Host "Excluded: bin, obj, logs, .git, .vs" -ForegroundColor DarkGray
Write-Host "Detection: content hash polling; Restart: sync local mirror + dotnet build --no-incremental + launch exe" -ForegroundColor DarkGray
Write-Host "Source is shared; build and run happen from local mirror per machine." -ForegroundColor DarkGray
Write-Host "Press Ctrl+C to stop." -ForegroundColor DarkGray

$lastSnapshot = Get-SourceSnapshot
Write-Host "Initial source file count: $($lastSnapshot.Count)" -ForegroundColor DarkGray
$process = Start-GunlineApp

try {
    while ($true) {
        Start-Sleep -Seconds $PollSeconds
        $currentSnapshot = Get-SourceSnapshot
        if ($currentSnapshot.Stamp -eq $lastSnapshot.Stamp) {
            continue
        }

        Start-Sleep -Milliseconds $DebounceMilliseconds
        $stableSnapshot = Get-SourceSnapshot
        if ($stableSnapshot.Stamp -ne $currentSnapshot.Stamp) {
            continue
        }

        $changedNames = Get-ChangedSourceNames -Previous $lastSnapshot -Current $stableSnapshot
        $lastSnapshot = $stableSnapshot
        Write-Host ""
        Write-Host "Source changed. Rebuilding and restarting Gunline App..." -ForegroundColor Cyan
        foreach ($name in $changedNames) {
            Write-Host " - $name" -ForegroundColor DarkGray
        }
        Stop-GunlineApp -Process $process
        try {
            $process = Start-GunlineApp
        }
        catch {
            Write-Host "Build/start failed: $($_.Exception.Message)" -ForegroundColor Red
            $appExe = Get-AppExePath
            if (Test-Path $appExe) {
                Write-Host "Restarting last successful build..." -ForegroundColor Yellow
                $process = Start-Process -FilePath $appExe -WorkingDirectory (Split-Path -Parent $appExe) -PassThru
            }
        }
    }
}
finally {
    Stop-GunlineApp -Process $process
    Remove-Item Env:\FDC_GUNLINE_DEV_MASTER_IP -ErrorAction SilentlyContinue
    Remove-Item Env:\FDC_GUNLINE_DEV_USERNAME -ErrorAction SilentlyContinue
    Remove-Item Env:\FDC_GUNLINE_DEV_PASSWORD -ErrorAction SilentlyContinue
}
