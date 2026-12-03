# One-shot palette migration: violet/fuchsia -> Ocean Aura (sky/cyan/indigo).
# Replaces whole brand-gradient strings with the shared .bg-brand-gradient utility,
# then remaps remaining hues. Semantic colors (emerald/amber/rose) are untouched.
$ErrorActionPreference = 'Stop'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$files = Get-ChildItem -Recurse -File 'd:\demo\src' -Include *.tsx, *.ts
$map = @(
  @('bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-600', 'bg-brand-gradient'),
  @('bg-gradient-to-r from-violet-600 to-indigo-600', 'bg-brand-gradient'),
  @('bg-gradient-to-r from-violet-600 to-cyan-500', 'bg-brand-gradient'),
  @('bg-gradient-to-br from-violet-600 to-cyan-500', 'bg-brand-gradient'),
  @('bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-400', 'bg-brand-gradient'),
  @('hover:from-violet-700 hover:to-indigo-700', 'hover:brightness-110'),
  @('text-violet-600', 'text-sky-700'),
  @('text-cyan-600', 'text-cyan-700'),
  @('violet-', 'sky-'),
  @('fuchsia-', 'cyan-')
)

$changed = @()
foreach ($f in $files) {
  $c = [System.IO.File]::ReadAllText($f.FullName)
  $o = $c
  foreach ($m in $map) { $c = $c -replace [regex]::Escape($m[0]), $m[1] }
  if ($c -ne $o) {
    [System.IO.File]::WriteAllText($f.FullName, $c, $utf8NoBom)
    $changed += $f.FullName.Replace('D:\demo\', '')
  }
}
Write-Output "changed files ($($changed.Count)):"
$changed | ForEach-Object { Write-Output "  $_" }
$leftover = (Select-String -Path $files.FullName -Pattern 'violet-|fuchsia-' | Measure-Object).Count
Write-Output "remaining violet/fuchsia hits: $leftover"
