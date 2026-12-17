$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8952
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Write-Host "Serving $root on http://localhost:$port/"

$mime = @{
  ".html" = "text/html"
  ".css"  = "text/css"
  ".js"   = "application/javascript"
  ".json" = "application/json"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".ico"  = "image/x-icon"
}

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $req = $context.Request
  $res = $context.Response
  try {
    $path = $req.Url.LocalPath
    $filePath = Join-Path $root ($path.TrimStart("/"))
    $isFolder = Test-Path $filePath -PathType Container
    # Folder addresses open their index.html, as they do on GitHub Pages
    if ($isFolder -and $path.EndsWith("/")) { $filePath = Join-Path $filePath "index.html" }
    if ($isFolder -and -not $path.EndsWith("/")) {
      $res.StatusCode = 301
      $res.RedirectLocation = $req.Url.AbsolutePath + "/" + $req.Url.Query
    } elseif (Test-Path $filePath -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($filePath)
      $contentType = $mime[$ext]
      if (-not $contentType) { $contentType = "application/octet-stream" }
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      $res.ContentType = $contentType
      $res.ContentLength64 = $bytes.Length
      if ($req.HttpMethod -ne "HEAD") { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else {
      $res.StatusCode = 404
      $notFound = [System.Text.Encoding]::UTF8.GetBytes("Not found")
      $res.OutputStream.Write($notFound, 0, $notFound.Length)
    }
  } finally {
    $res.OutputStream.Close()
  }
}
