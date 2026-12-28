$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
foreach ($name in @('RiverLabFlow.exe', 'RiverLab.exe')) {
    $exe = Join-Path $root "desktop/$name"
    $process = Start-Process -FilePath $exe -ArgumentList '--self-test' -PassThru
    if (-not $process.WaitForExit(45000)) {
        $process.Kill()
        throw "$name failed to render or to transfer the test screenshot in 45 seconds"
    }
    if ($process.ExitCode -ne 0) { throw "$name exited with code $($process.ExitCode)" }
    Write-Output "$name passed"
}
