Add-Type -AssemblyName System.Drawing
$assets = Join-Path (Split-Path $PSScriptRoot -Parent) "assets"
$points = @(
  @(@(210, 430), @(512, 270), @(814, 430), @(512, 590)),
  @(@(330, 510), @(512, 608), @(694, 510), @(694, 644), @(630, 699), @(512, 730), @(394, 699), @(330, 644)),
  @(@(776, 449), @(805, 432), @(805, 635), @(776, 635))
)
foreach ($name in @("tauheed-icon.png", "tauheed-foreground.png")) {
  $bitmap = [System.Drawing.Bitmap]::new(1024, 1024)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  if ($name -eq "tauheed-icon.png") {
    $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml("#5849D3"))
  } else { $graphics.Clear([System.Drawing.Color]::Transparent) }
  foreach ($polygon in $points) {
    $vertices = [System.Drawing.Point[]]@($polygon | ForEach-Object { [System.Drawing.Point]::new($_[0], $_[1]) })
    $graphics.FillPolygon([System.Drawing.Brushes]::White, $vertices)
  }
  $bitmap.Save((Join-Path $assets $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
}
