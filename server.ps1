param([int]$Port = 8780)
$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Host "KARISAL VASTU AI Server listening on http://localhost:$Port/" -ForegroundColor Cyan

try {
    while ($true) {
        $client = $listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 3000
            $client.SendTimeout = 3000
            $stream = $client.GetStream()
            $sr = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
            $reqLine = $sr.ReadLine()
            if ([string]::IsNullOrWhiteSpace($reqLine)) { $client.Close(); continue }
            while ($true) {
                $hLine = $sr.ReadLine()
                if ($null -eq $hLine -or $hLine -eq "") { break }
            }
            $parts = $reqLine -split ' '
            $rawTarget = if ($parts.Count -ge 2) { $parts[1] } else { '/' }
            $rel = ($rawTarget -split '\?')[0].TrimStart('/')
            if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
            $full = [System.IO.Path]::GetFullPath((Join-Path $RootDir ($rel -replace '/', '\')))
            $rootFull = [System.IO.Path]::GetFullPath($RootDir)
            if (-not $full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $full -PathType Leaf)) {
                $nf = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
                $hdr = "HTTP/1.1 404 Not Found`r`nContent-Length: $($nf.Length)`r`nConnection: close`r`n`r`n"
                $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
                $stream.Write($hb, 0, $hb.Length)
                $stream.Write($nf, 0, $nf.Length)
            } else {
                $bytes = [System.IO.File]::ReadAllBytes($full)
                $mime = switch ([System.IO.Path]::GetExtension($full).ToLower()) {
                    '.html' { 'text/html; charset=utf-8' }
                    '.css'  { 'text/css; charset=utf-8' }
                    '.js'   { 'application/javascript; charset=utf-8' }
                    default { 'text/plain; charset=utf-8' }
                }
                $hdr = "HTTP/1.1 200 OK`r`nContent-Type: $mime`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
                $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
                $stream.Write($hb, 0, $hb.Length)
                $stream.Write($bytes, 0, $bytes.Length)
            }
            $stream.Flush()
        } catch {} finally {
            try { $client.Close() } catch {}
        }
    }
} finally {
    $listener.Stop()
}
