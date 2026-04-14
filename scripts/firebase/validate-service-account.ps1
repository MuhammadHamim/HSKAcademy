param(
  [string]$CredentialsPath = $env:GOOGLE_APPLICATION_CREDENTIALS
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($CredentialsPath)) {
  throw "GOOGLE_APPLICATION_CREDENTIALS is not set."
}

$resolvedPath = if ([System.IO.Path]::IsPathRooted($CredentialsPath)) {
  $CredentialsPath
} else {
  Join-Path (Get-Location) $CredentialsPath
}

if (-not (Test-Path $resolvedPath)) {
  throw "Service account file not found: $resolvedPath"
}

$json = Get-Content $resolvedPath -Raw | ConvertFrom-Json
$required = @("project_id", "client_email", "private_key")
$missing = @()
foreach ($key in $required) {
  if (-not $json.PSObject.Properties.Name.Contains($key) -or [string]::IsNullOrWhiteSpace($json.$key)) {
    $missing += $key
  }
}

if ($missing.Count -gt 0) {
  throw "Service account file is missing required keys: $($missing -join ', ')"
}

Write-Output "Firebase service account file is valid."
Write-Output "project_id=$($json.project_id)"
Write-Output "client_email=$($json.client_email)"
