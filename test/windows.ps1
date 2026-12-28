param([string]$AppFolder = (Join-Path (Split-Path $PSScriptRoot -Parent) 'desktop'))
$ErrorActionPreference = 'Stop'
foreach ($name in @('RiverLabFlow.exe', 'RiverLab.exe')) {
    $exe = Join-Path $AppFolder $name
    $log = Join-Path $env:TEMP 'riverlab-test.log'
    $process = Start-Process -FilePath $exe -ArgumentList '--self-test' -PassThru
    $ended = $process.WaitForExit(30000)
    if (Test-Path $log) { Get-Content $log }
    if (-not $ended) {
        $process.Kill()
        throw "$name failed to render or to transfer the test screenshot in 30 seconds"
    }
    if ($process.ExitCode -ne 0) { throw "$name exited with code $($process.ExitCode)" }
    Write-Output "$name passed"
}
