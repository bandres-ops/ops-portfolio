param(
  [string]$ApiUrl = 'http://127.0.0.1:5000',
  [int]$IntervalSeconds = 5,
  [int]$DurationSeconds = 60,
  [string]$Output = 'load-metrics.jsonl'
)

$forbidden = 'neon\.tech|render\.com|upstash|resend\.com|mercadopago\.(com|com\.ar)'
if ($ApiUrl -match $forbidden) { throw 'Refusing external/production-looking metrics target.' }

$end = (Get-Date).AddSeconds($DurationSeconds)
if (Test-Path $Output) { Remove-Item -LiteralPath $Output -Force }
while ((Get-Date) -lt $end) {
  try {
    $metrics = Invoke-WebRequest -UseBasicParsing -Uri "$ApiUrl/metrics" -TimeoutSec 5
    $selected = @($metrics.Content -split "`n" | Where-Object { $_ -match '^identifikte_(process_cpu_usage_ratio|process_resident_memory_bytes|http_requests_total|http_errors_total)' })
    [pscustomobject]@{ timestamp = (Get-Date).ToUniversalTime().ToString('o'); api_metrics = $selected } |
      ConvertTo-Json -Compress | Add-Content -LiteralPath $Output
  } catch {
    [pscustomobject]@{ timestamp = (Get-Date).ToUniversalTime().ToString('o'); error = 'metrics_unavailable' } |
      ConvertTo-Json -Compress | Add-Content -LiteralPath $Output
  }
  Start-Sleep -Seconds $IntervalSeconds
}
