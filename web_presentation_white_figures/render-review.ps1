param(
    [int]$Width = 1600,
    [int]$Height = 900,
    [string]$OutputDirectory = "",
    [switch]$IncludeCameras
)

$ErrorActionPreference = 'Stop'
$ProjectDirectory = Split-Path -Parent $PSScriptRoot
$ReviewArguments = @('--width', $Width, '--height', $Height)

if ($OutputDirectory) {
    $ReviewArguments += @('--output', $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory))
}
if ($IncludeCameras) {
    $ReviewArguments += '--include-cameras'
}

Push-Location -LiteralPath $ProjectDirectory
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Astro build failed.' }

    node (Join-Path $PSScriptRoot 'render-review.mjs') @ReviewArguments
    if ($LASTEXITCODE -ne 0) { throw 'Screenshot export failed.' }
} finally {
    Pop-Location
}
