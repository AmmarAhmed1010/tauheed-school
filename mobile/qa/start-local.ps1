param(
  [string]$StageDirectory = (Join-Path $env:TEMP ("tauheed-qa-" + [guid]::NewGuid().ToString("N")))
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$stage = [System.IO.Path]::GetFullPath($StageDirectory)
if (Test-Path -LiteralPath $stage) { throw "Choose a new, empty staging path." }
if (!(Test-Path -LiteralPath (Join-Path $root "node_modules"))) { throw "Install root dependencies first." }
New-Item -ItemType Directory -Path $stage | Out-Null
foreach ($name in @("app", "components", "lib", "supabase", "types", "package.json", "next.config.js", "tsconfig.json", "next-env.d.ts")) {
  Copy-Item -LiteralPath (Join-Path $root $name) -Destination $stage -Recurse
}
New-Item -ItemType Junction -Path (Join-Path $stage "node_modules") -Target (Join-Path $root "node_modules") | Out-Null
$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:3103"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = "qa-local-anon"
$env:SUPABASE_SERVICE_ROLE_KEY = "qa-local-service"
$env:SCHOOL_API_ORIGIN = ""
Write-Output "Starting isolated QA server from $stage"
Push-Location $stage
try {
  & node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3102
  exit $LASTEXITCODE
} finally { Pop-Location }
