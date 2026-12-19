param([string]$Gradle = "gradle")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -LiteralPath (Join-Path $root ".env.android-signing") | ConvertFrom-StringData
$key = Join-Path $root "android/tauheed-release.p12"
if (!(Test-Path -LiteralPath $key) -or !$config.TAUHEED_KEYSTORE_PASSWORD) {
    throw "The release signing key and password are required."
}
$previousPath = $env:TAUHEED_KEYSTORE_PATH
$previousPassword = $env:TAUHEED_KEYSTORE_PASSWORD
try {
    $env:TAUHEED_KEYSTORE_PATH = $key
    $env:TAUHEED_KEYSTORE_PASSWORD = $config.TAUHEED_KEYSTORE_PASSWORD
    & $Gradle -p (Join-Path $root "android") :app:assembleRelease --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "Android release build failed." }
    $output = Join-Path $root "artifacts"
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    Copy-Item -LiteralPath (Join-Path $root "android/app/build/outputs/apk/release/app-release.apk") -Destination (Join-Path $output "Tauheed-School.apk")
} finally {
    $env:TAUHEED_KEYSTORE_PATH = $previousPath
    $env:TAUHEED_KEYSTORE_PASSWORD = $previousPassword
}
