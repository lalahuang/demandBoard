$ErrorActionPreference = "Continue"

$logRoot = Join-Path $env:LOCALAPPDATA "DemandBoard\logs"
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
$logFile = Join-Path $logRoot "agent-reach-install.log"

function Write-InstallLog {
  param([string]$Message)
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  Add-Content -Path $logFile -Value $line -Encoding UTF8
  Write-Host $line
}

function Invoke-LoggedCommand {
  param(
    [string]$FilePath,
    [string[]]$Arguments,
    [int]$TimeoutMs = 300000
  )

  $printable = "$FilePath $($Arguments -join ' ')"
  Write-InstallLog "`$ $printable"

  try {
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = New-Object System.Diagnostics.ProcessStartInfo
    $process.StartInfo.FileName = $FilePath
    foreach ($arg in $Arguments) {
      [void]$process.StartInfo.ArgumentList.Add($arg)
    }
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.Environment["CI"] = "1"
    $process.StartInfo.Environment["PYTHONUNBUFFERED"] = "1"

    [void]$process.Start()
    $completed = $process.WaitForExit($TimeoutMs)

    if (-not $completed) {
      try { $process.Kill($true) } catch {}
      Write-InstallLog "Command timed out: $printable"
      return $false
    }

    $stdout = $process.StandardOutput.ReadToEnd()
    $stderr = $process.StandardError.ReadToEnd()
    if ($stdout.Trim().Length -gt 0) { Write-InstallLog $stdout.Trim() }
    if ($stderr.Trim().Length -gt 0) { Write-InstallLog $stderr.Trim() }

    if ($process.ExitCode -ne 0) {
      Write-InstallLog "Command exited with code $($process.ExitCode): $printable"
      return $false
    }

    return $true
  } catch {
    Write-InstallLog "Command failed: $printable"
    Write-InstallLog $_.Exception.Message
    return $false
  }
}

function Add-PythonScriptsToPath {
  $paths = New-Object System.Collections.Generic.List[string]

  $commonRoots = @(
    (Join-Path $env:APPDATA "Python"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python")
  )

  foreach ($root in $commonRoots) {
    if (Test-Path $root) {
      Get-ChildItem -Path $root -Directory -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match "Scripts$" } |
        ForEach-Object { [void]$paths.Add($_.FullName) }
    }
  }

  foreach ($path in $paths) {
    if ($env:PATH -notlike "*$path*") {
      $env:PATH = "$path;$env:PATH"
    }
  }
}

function Install-OpenCliPackage {
  $npmCandidates = @("npm.cmd", "npm")
  foreach ($candidate in $npmCandidates) {
    $command = Get-Command $candidate -ErrorAction SilentlyContinue
    if ($command) {
      if (Invoke-LoggedCommand -FilePath $command.Source -Arguments @("install", "-g", "@jackwener/opencli") -TimeoutMs 300000) {
        return $true
      }
    }
  }

  Write-InstallLog "OpenCLI npm package was not installed. Node.js LTS/npm is required for OpenCLI."
  return $false
}

function Test-AgentReach {
  Add-PythonScriptsToPath
  return Invoke-LoggedCommand -FilePath "agent-reach" -Arguments @("--version") -TimeoutMs 20000
}

Write-InstallLog "DemandBoard Agent-Reach bootstrap started."
Write-InstallLog "Log file: $logFile"

if (Test-AgentReach) {
  Write-InstallLog "Agent-Reach is already installed."
} else {
  Write-InstallLog "Agent-Reach was not found. Trying Python pip installation."

  $pythonCandidates = @(
    @{ File = "py"; Args = @("-3", "-m", "pip", "install", "--upgrade", "https://github.com/Panniantong/agent-reach/archive/main.zip") },
    @{ File = "python"; Args = @("-m", "pip", "install", "--upgrade", "https://github.com/Panniantong/agent-reach/archive/main.zip") },
    @{ File = "python3"; Args = @("-m", "pip", "install", "--upgrade", "https://github.com/Panniantong/agent-reach/archive/main.zip") }
  )

  $pipOk = $false
  foreach ($candidate in $pythonCandidates) {
    if (Invoke-LoggedCommand -FilePath $candidate.File -Arguments $candidate.Args -TimeoutMs 300000) {
      $pipOk = $true
      break
    }
  }

  Add-PythonScriptsToPath

  if (-not $pipOk -or -not (Test-AgentReach)) {
    Write-InstallLog "Agent-Reach automatic installation failed. User can retry inside DemandBoard."
    exit 0
  }
}

Write-InstallLog "Installing OpenCLI npm package for bundled common backends."
[void](Install-OpenCliPackage)

Write-InstallLog "Running agent-reach install --env=auto --channels opencli for bundled common backends."
[void](Invoke-LoggedCommand -FilePath "agent-reach" -Arguments @("install", "--env=auto", "--channels", "opencli") -TimeoutMs 600000)

Write-InstallLog "Running agent-reach doctor --json."
[void](Invoke-LoggedCommand -FilePath "agent-reach" -Arguments @("doctor", "--json") -TimeoutMs 60000)

Write-InstallLog "DemandBoard Agent-Reach bootstrap finished."
exit 0

