param(
  [string]$BuildDirectory = (Join-Path $env:SystemDrive ("thm-" + [guid]::NewGuid().ToString("N").Substring(0, 4))),
  [string]$OutputFile = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) "artifacts/Tauheed-School-Mobile-preview.apk")
)
$ErrorActionPreference = "Stop"
$source = Split-Path $PSScriptRoot -Parent
$build = [System.IO.Path]::GetFullPath($BuildDirectory)
if (Test-Path -LiteralPath $build) { throw "Build directory already exists. Choose a new short path." }
if (!$env:JAVA_HOME -or (!$env:ANDROID_HOME -and !$env:ANDROID_SDK_ROOT)) {
  throw "Set JAVA_HOME and ANDROID_HOME or ANDROID_SDK_ROOT first."
}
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
  $contents.Replace("android {", "android {`r`n    externalNativeBuild { cmake { buildStagingDirectory file('../../.cxx') } }") |
    Set-Content -LiteralPath $gradleFile
  Push-Location android
  try {
    & .\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64" --max-workers=2
    if ($LASTEXITCODE) { throw "Gradle build failed." }
  } finally { Pop-Location }
  $parent = Split-Path $OutputFile -Parent
  New-Item -ItemType Directory -Force -Path $parent | Out-Null
  Copy-Item -LiteralPath (Join-Path $build "android/app/build/outputs/apk/release/app-release.apk") -Destination $OutputFile
  Write-Output "Preview APK: $OutputFile"
  Write-Output "Temporary build files remain at $build"
} finally { Pop-Location }
