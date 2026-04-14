param(
  [string]$RepoRoot = "."
)

$ErrorActionPreference = "Stop"

$manifest = Join-Path $RepoRoot "HSKAcademyDB/BACKUP_SHA256SUMS.txt"
if (-not (Test-Path $manifest)) {
  throw "Manifest not found: $manifest"
}

$lines = Get-Content $manifest | Where-Object { $_ -and -not $_.StartsWith("#") }
if ($lines.Count -eq 0) {
  throw "No checksum entries found in manifest: $manifest"
}

$failed = @()
foreach ($line in $lines) {
  if ($line -notmatch "^([a-f0-9]{64})\s{2}(.+)$") {
    $failed += "Invalid manifest line format: $line"
    continue
  }

  $expected = $matches[1]
  $name = $matches[2]
  $path = Join-Path (Join-Path $RepoRoot "HSKAcademyDB") $name

  if (-not (Test-Path $path)) {
    $failed += "Missing file: $name"
    continue
  }

  $actual = (Get-FileHash -Algorithm SHA256 $path).Hash.ToLower()
  if ($actual -ne $expected) {
    $failed += "Checksum mismatch: $name expected=$expected actual=$actual"
  }
}

if ($failed.Count -gt 0) {
  $failed | ForEach-Object { Write-Error $_ }
  throw "Backup checksum verification failed."
}

Write-Output "Backup checksum verification passed for $($lines.Count) files."
