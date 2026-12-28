# Only run in a fresh GitHub Actions VM. Never change an existing user's installation.
$ErrorActionPreference = 'Stop'
$program = Join-Path $env:LOCALAPPDATA 'Programs\RiverLab'
$profilePath = Join-Path $env:LOCALAPPDATA 'RiverLab'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'RiverLab'
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\RiverLab'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {throw 'Requires GitHub-hosted runner'}
foreach ($item in @($program,$profilePath,$key,$menu,"$desktop\RiverLab.lnk","$desktop\RiverLab Flow.lnk")) {
    if (Test-Path $item) {throw "Existing data in $item"}
}
function Invoke-RiverSetup([string]$file) {
    $p = Start-Process -FilePath $file -ArgumentList '/S' -PassThru -Wait
    if ($p.ExitCode -ne 0) {throw "$file returned $($p.ExitCode)"}
}
function Assert-RiverState([bool]$installed) {
    foreach ($item in @($key,"$program\Uninstall.exe","$program\RiverLab.exe","$program\RiverLabFlow.exe",
          "$desktop\RiverLab.lnk","$desktop\RiverLab Flow.lnk","$menu\RiverLab.lnk","$menu\RiverLab Flow.lnk")) {
        if ((Test-Path $item) -ne $installed) {throw "Unexpected state for $item"}
    }
}
$setup = Join-Path (Split-Path $PSScriptRoot -Parent) 'RiverLab-Setup-x64.exe'
Get-FileHash $setup
# Start from the actual published 0.8.0 installer, the first version with
# the updater. Verify it independently of the new build.
$root = Split-Path $PSScriptRoot -Parent
$previous = Join-Path $root 'previous\RiverLab-Setup-x64.exe'
if ((Get-FileHash $previous).Hash -ne '854e08022fb3152eb1329c8b65e1948bf62bfe658f47c11f417bf19765cfe030') {
    throw 'Unexpected installer for version 0.8.0'
}
Invoke-RiverSetup $previous
Assert-RiverState $true
if ((Get-ItemProperty $key).DisplayVersion -ne '0.8.0') {throw 'Unexpected initial version'}
New-Item -ItemType Directory -Path $profilePath -Force | Out-Null
$marker = Join-Path $profilePath 'test-user-data'
Set-Content -Path $marker -Value 'retained'
# Stage the candidate locally since it is not yet published.
$version = (Get-Content "$root\desktop\version" -Raw).Trim()
$updates = Join-Path $profilePath 'Updates'
New-Item -ItemType Directory -Path $updates -Force | Out-Null
Copy-Item "$root\update.json" "$updates\pending.json"
Copy-Item $setup "$updates\setup-$version.exe"
Set-Content "$updates\checked" -Value 'fixture'
function Open-RiverWindow([string]$exe) {
    $app = Start-Process -FilePath "$program\$exe" -PassThru
    for ($i=0; $i -lt 120; $i++) {
        $app.Refresh()
        if ($app.HasExited) {throw "$exe exited before opening"}
        if ($app.MainWindowHandle -ne 0) {return $app}
        Start-Sleep -Milliseconds 200
    }
    throw "$exe failed to open"
}
function Close-RiverWindow($app) {
    if (!$app.CloseMainWindow() -or !$app.WaitForExit(15000)) {throw 'Graceful close failed'}
}
$review = Open-RiverWindow 'RiverLab.exe'
$flow = Open-RiverWindow 'RiverLabFlow.exe'
Start-Sleep -Seconds 2
Close-RiverWindow $review
Start-Sleep -Seconds 2
if ((Get-ItemProperty $key).DisplayVersion -ne '0.8.0' -or $flow.HasExited) {throw 'Updated during active session'}
Close-RiverWindow $flow
for ($i=0; $i -lt 100; $i++) {
    if ((Get-ItemProperty $key).DisplayVersion -eq $version) {break}
    Start-Sleep -Milliseconds 250
}
if ((Get-ItemProperty $key).DisplayVersion -ne $version) {throw 'Automatic update failed after last window closed'}
Start-Sleep -Seconds 1
if ((Get-Content $marker) -ne 'retained') {throw 'Update changed user profile'}
Assert-RiverState $true
Write-Output "Signed automatic upgrade from 0.8.0 to $version passed after both windows closed"
Invoke-RiverSetup $setup
Assert-RiverState $true
Expand-Archive RiverLab-Windows-x64.zip -DestinationPath package
foreach ($exe in @('RiverLab.exe','RiverLabFlow.exe')) {
    if ((Get-FileHash "$program\$exe").Hash -ne (Get-FileHash "package\$exe").Hash) { throw 'Installer and portable archive differ' }
}
& "$PSScriptRoot\windows.ps1" -AppFolder $program
Invoke-RiverSetup "$program\Uninstall.exe"
Assert-RiverState $false
if ((Get-Content $marker) -ne 'retained') {throw 'The installer changed user data'}
Write-Output 'Setup, update, app launch, screenshots, shortcuts, uninstall and user profile retention passed'
