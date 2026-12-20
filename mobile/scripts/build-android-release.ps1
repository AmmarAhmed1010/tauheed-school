param(
  [string]$BuildDirectory = (Join-Path $env:SystemDrive ("thr-" + [guid]::NewGuid().ToString("N").Substring(0, 4))),
  [string]$OutputFile = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) "artifacts/Tauheed-School-Mobile.apk")
)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$source = Join-Path $root "mobile"
$build = [System.IO.Path]::GetFullPath($BuildDirectory)
$key = Join-Path $root "android/tauheed-release.p12"
$configPath = Join-Path $root ".env.android-signing"
if (Test-Path -LiteralPath $build) { throw "Build directory already exists. Choose a new short path." }
if (!$env:JAVA_HOME -or (!$env:ANDROID_HOME -and !$env:ANDROID_SDK_ROOT)) { throw "Set JAVA_HOME and Android SDK paths first." }
if (!(Test-Path -LiteralPath $key) -or !(Test-Path -LiteralPath $configPath)) { throw "The school release signing key and configuration are required." }
$config = Get-Content -LiteralPath $configPath | ConvertFrom-StringData
if (!$config.TAUHEED_KEYSTORE_PASSWORD) { throw "The release signing password is missing." }
$oldPath = $env:TAUHEED_KEYSTORE_PATH
$oldPassword = $env:TAUHEED_KEYSTORE_PASSWORD
try {
  $env:TAUHEED_KEYSTORE_PATH = $key
  $env:TAUHEED_KEYSTORE_PASSWORD = $config.TAUHEED_KEYSTORE_PASSWORD
  New-Item -ItemType Directory -Path $build | Out-Null
  foreach ($name in @("src", "assets", "scripts", "app.json", "package.json", "package-lock.json",
    "tsconfig.json", "eslint.config.js", ".npmrc", ".gitignore", "eas.json")) {
    Copy-Item -LiteralPath (Join-Path $source $name) -Destination $build -Recurse
  }
  Push-Location $build
  try {
    & npm.cmd ci
    if ($LASTEXITCODE) { throw "npm ci failed." }
    & npx.cmd expo prebuild --platform android --no-install
    if ($LASTEXITCODE) { throw "Expo prebuild failed." }
    $gradleFile = Join-Path $build "android/app/build.gradle"
    $contents = Get-Content -LiteralPath $gradleFile -Raw
    if (!$contents.Contains("signingConfigs {") -or !$contents.Contains("signingConfig signingConfigs.debug")) {
      throw "The generated signing configuration has changed. Review the release build script."
    }
    $schoolSigning = @'
signingConfigs {
        schoolRelease {
            storeFile file(System.getenv("TAUHEED_KEYSTORE_PATH"))
            storeType "PKCS12"
            storePassword System.getenv("TAUHEED_KEYSTORE_PASSWORD")
            keyAlias "tauheed"
            keyPassword System.getenv("TAUHEED_KEYSTORE_PASSWORD")
        }
'@
    $contents = $contents.Replace("signingConfigs {", $schoolSigning)
    $contents = $contents.Replace("signingConfig signingConfigs.debug", "signingConfig signingConfigs.schoolRelease")
    $contents = $contents.Replace("android {", "android {`r`n    externalNativeBuild { cmake { buildStagingDirectory file('../../.cxx') } }")
    Set-Content -LiteralPath $gradleFile -Value $contents -Encoding UTF8
    Push-Location android
    try {
      & .\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64" --max-workers=2
      if ($LASTEXITCODE) { throw "Gradle build failed." }
    } finally { Pop-Location }
    New-Item -ItemType Directory -Force -Path (Split-Path $OutputFile -Parent) | Out-Null
    Copy-Item -LiteralPath (Join-Path $build "android/app/build/outputs/apk/release/app-release.apk") -Destination $OutputFile
    Write-Output "Signed APK: $OutputFile"
    Write-Output "Temporary build directory: $build"
  } finally { Pop-Location }
} finally {
  $env:TAUHEED_KEYSTORE_PATH = $oldPath
  $env:TAUHEED_KEYSTORE_PASSWORD = $oldPassword
}
