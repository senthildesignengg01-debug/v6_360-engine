$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$listener = $null
$port = 0
foreach ($candidate in 8000..8020) {
  try {
    $tryListener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $candidate)
    $tryListener.Start()
    $listener = $tryListener
    $port = $candidate
    break
  } catch {
    if ($tryListener) { $tryListener.Stop() }
  }
}
if (-not $listener) { throw 'Could not start the local website server. Ports 8000-8020 may be unavailable.' }
$url = "http://127.0.0.1:$port/"
Write-Host "V6 Engine website is running at $url" -ForegroundColor Cyan
Write-Host 'Keep this window open while using the website. Press Ctrl+C to stop the server.' -ForegroundColor Gray
Start-Process $url
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json';
  '.webm' = 'video/webm'; '.webp' = 'image/webp'; '.png' = 'image/png';
  '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.svg' = 'image/svg+xml';
  '.ico' = 'image/x-icon'; '.mp4' = 'video/mp4'
}
try {
  while ($listener) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::ASCII, $false, 1024, $true)
      $request = $reader.ReadLine()
      if (-not $request) { $client.Close(); continue }
      while ($line = $reader.ReadLine()) { if ($line.Length -eq 0) { break } }
      $parts = $request.Split(' ')
      $path = [Uri]::UnescapeDataString(($parts[1] -split '\?')[0]).TrimStart('/')
      if ([string]::IsNullOrWhiteSpace($path)) { $path = 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $path))
      $safePrefix = $root.TrimEnd('\') + '\'
      if (-not $file.StartsWith($safePrefix, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
        $body = [Text.Encoding]::UTF8.GetBytes('Not found')
        $status = '404 Not Found'
        $type = 'text/plain; charset=utf-8'
      } else {
        $body = [IO.File]::ReadAllBytes($file)
        $status = '200 OK'
        $ext = [IO.Path]::GetExtension($file).ToLowerInvariant()
        $type = $mime[$ext]
        if (-not $type) { $type = 'application/octet-stream' }
      }
      $headers = "HTTP/1.1 $status`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nAccess-Control-Allow-Origin: *`r`nConnection: close`r`n`r`n"
      $head = [Text.Encoding]::ASCII.GetBytes($headers)
      $stream.Write($head, 0, $head.Length)
      $stream.Write($body, 0, $body.Length)
      $stream.Flush()
      $reader.Dispose()
    } finally { $client.Close() }
  }
} finally { if ($listener) { $listener.Stop() } }
