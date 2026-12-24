# Serves the "app" folder to this computer only. Nothing is sent to the internet.
param([int]$Port = 5236, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'app'))
$address = "http://localhost:$Port/"
$types = @{
    '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript'; '.mjs' = 'text/javascript'; '.css' = 'text/css'
    '.wasm' = 'application/wasm'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.webmanifest' = 'application/manifest+json'
    '.woff2' = 'font/woff2'; '.otf' = 'font/otf'; '.json' = 'application/json'
}
if (-not (Test-Path (Join-Path $root 'index.html'))) {
    Write-Host 'The "app" folder is missing. Extract the whole ZIP file first, then start OwnPDF again.'
    exit 1
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($address)
try {
    $listener.Start()
} catch {
    # The port is taken. When OwnPDF itself has it, only open the page.
    $page = ''
    try { $page = (Invoke-WebRequest -Uri $address -UseBasicParsing -TimeoutSec 5).Content } catch { }
    if ($page -match '<title>OwnPDF') {
        Write-Host "OwnPDF already runs at $address"
        if (-not $NoBrowser) { Start-Process $address }
        exit 0
    }
    Write-Host "Another program uses port $Port. Start OwnPDF with another port, for example: OwnPDF.cmd -Port 5237"
    exit 1
}

Write-Host "OwnPDF runs at $address"
Write-Host 'Your files stay on this computer. Close this window to stop.'
if (-not $NoBrowser) { Start-Process $address }

try {
    while ($listener.IsListening) {
        # Short waits, so that Ctrl+C works.
        $next = $listener.GetContextAsync()
        while (-not $next.AsyncWaitHandle.WaitOne(300)) { }
        $context = $next.GetAwaiter().GetResult()
        $response = $context.Response
        try {
            $name = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
            if ($name -eq '') { $name = 'index.html' }
            $file = [IO.Path]::GetFullPath((Join-Path $root $name))
            $inside = $file.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
            if ($inside -and (Test-Path -LiteralPath $file -PathType Leaf)) {
                $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
                if ($type) { $response.ContentType = $type } else { $response.ContentType = 'application/octet-stream' }
                $response.Headers['Cache-Control'] = 'no-cache'
                $response.Headers['X-Content-Type-Options'] = 'nosniff'
                # The Office tools need these three.
                $response.Headers['Cross-Origin-Opener-Policy'] = 'same-origin'
                $response.Headers['Cross-Origin-Embedder-Policy'] = 'require-corp'
                $response.Headers['Cross-Origin-Resource-Policy'] = 'same-origin'
                $bytes = [IO.File]::ReadAllBytes($file)
                $response.ContentLength64 = $bytes.Length
                if ($context.Request.HttpMethod -ne 'HEAD') { $response.OutputStream.Write($bytes, 0, $bytes.Length) }
            } else {
                $response.StatusCode = 404
            }
        } catch {
            # The browser closed the connection. The next request is not affected.
        } finally {
            try { $response.Close() } catch { }
        }
    }
} finally {
    $listener.Close()
}
