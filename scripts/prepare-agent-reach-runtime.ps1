param(
  [string]$PythonVersion = "3.12.8",
  [string]$RuntimeDir = "resources\agent-reach-runtime"
)

$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$runtimePath = Join-Path $repoRoot $RuntimeDir
$pythonDir = Join-Path $runtimePath "python"
$downloadsDir = Join-Path $runtimePath ".downloads"
$pythonZip = Join-Path $downloadsDir "python-$PythonVersion-embed-amd64.zip"
$getPip = Join-Path $downloadsDir "get-pip.py"
$pythonExe = Join-Path $pythonDir "python.exe"
$agentReachCmd = Join-Path $runtimePath "agent-reach.cmd"
$manifestPath = Join-Path $runtimePath "runtime-manifest.json"

function Write-Step {
  param([string]$Message)
  Write-Host "[agent-reach-runtime] $Message"
}

function Invoke-NativeChecked {
  param(
    [string]$FilePath,
    [string[]]$Arguments,
    [string]$FailureMessage
  )

  & $FilePath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$FailureMessage Exit code: $LASTEXITCODE"
  }
}

function Resolve-NpmCommand {
  $candidates = @("npm.cmd", "npm")
  foreach ($candidate in $candidates) {
    $command = Get-Command $candidate -ErrorAction SilentlyContinue
    if ($command) {
      return $command.Source
    }
  }

  throw "npm was not found in PATH. Install Node.js LTS before preparing Agent-Reach OpenCLI backend."
}

New-Item -ItemType Directory -Force -Path $runtimePath | Out-Null
New-Item -ItemType Directory -Force -Path $downloadsDir | Out-Null

if (-not (Test-Path $pythonExe)) {
  $pythonUrl = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
  Write-Step "Downloading portable Python $PythonVersion"
  Invoke-WebRequest -Uri $pythonUrl -OutFile $pythonZip

  if (Test-Path $pythonDir) {
    Remove-Item -Recurse -Force $pythonDir
  }
  New-Item -ItemType Directory -Force -Path $pythonDir | Out-Null
  Expand-Archive -Path $pythonZip -DestinationPath $pythonDir -Force

  $pthFile = Get-ChildItem -Path $pythonDir -Filter "python*._pth" | Select-Object -First 1
  if ($pthFile) {
    $content = Get-Content $pthFile.FullName
    $content = $content | ForEach-Object {
      if ($_ -eq "#import site") { "import site" } else { $_ }
    }
    Set-Content -Path $pthFile.FullName -Value $content -Encoding ASCII
  }
} else {
  Write-Step "Portable Python already exists"
}

if (-not (Test-Path $getPip)) {
  Write-Step "Downloading get-pip.py"
  Invoke-WebRequest -Uri "https://bootstrap.pypa.io/get-pip.py" -OutFile $getPip
}

Write-Step "Installing pip into portable Python"
Invoke-NativeChecked -FilePath $pythonExe -Arguments @($getPip, "--no-warn-script-location") -FailureMessage "Failed to install pip."

Write-Step "Installing Python build tooling"
Invoke-NativeChecked -FilePath $pythonExe -Arguments @("-m", "pip", "install", "--upgrade", "--no-warn-script-location", "hatchling", "setuptools", "wheel") -FailureMessage "Failed to install Python build tooling."

Write-Step "Installing Agent-Reach into portable Python"
$agentReachInstallSpecs = @(
  "https://github.com/Panniantong/agent-reach/archive/main.zip"
)

$agentReachInstalled = $false
foreach ($spec in $agentReachInstallSpecs) {
  Write-Step "Trying pip install: $spec"
  & $pythonExe -m pip install --upgrade --no-warn-script-location --no-build-isolation $spec
  if ($LASTEXITCODE -eq 0) {
    $agentReachInstalled = $true
    break
  }
}

if (-not $agentReachInstalled) {
  throw "Failed to install Agent-Reach from official GitHub archive. Check network access and Python build tooling output above."
}

Write-Step "Writing agent-reach.cmd shim"
Set-Content -Path $agentReachCmd -Encoding ASCII -Value @"
@echo off
set "RUNTIME_DIR=%~dp0"
set "PATH=%RUNTIME_DIR%python;%RUNTIME_DIR%python\Scripts;%PATH%"
"%RUNTIME_DIR%python\Scripts\agent-reach.exe" %*
"@

$manifest = [ordered]@{
  runtime = "agent-reach-runtime"
  pythonVersion = $PythonVersion
  preparedAt = (Get-Date).ToUniversalTime().ToString("o")
  entry = "agent-reach.cmd"
  layout = "python-embed-amd64"
}
$manifest | ConvertTo-Json -Depth 4 | Set-Content -Path $manifestPath -Encoding UTF8

Write-Step "Verifying bundled Agent-Reach"
Invoke-NativeChecked -FilePath $agentReachCmd -Arguments @("--version") -FailureMessage "Bundled Agent-Reach verification failed."

Write-Step "Installing OpenCLI npm package for bundled backend"
$npmCommand = Resolve-NpmCommand
Invoke-NativeChecked -FilePath $npmCommand -Arguments @("install", "-g", "@jackwener/opencli") -FailureMessage "Failed to install OpenCLI npm package."

Write-Step "Installing bundled common Agent-Reach backends"
Invoke-NativeChecked -FilePath $agentReachCmd -Arguments @("install", "--env=auto", "--channels", "opencli") -FailureMessage "Failed to install OpenCLI common backend."

Write-Step "Runtime ready at $runtimePath"

