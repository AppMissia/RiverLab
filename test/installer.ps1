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
Invoke-RiverSetup $setup
Assert-RiverState $true
New-Item -ItemType Directory -Path $profilePath -Force | Out-Null
$marker = Join-Path $profilePath 'test-user-data'
Set-Content -Path $marker -Value 'retained'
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
