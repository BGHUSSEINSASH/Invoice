$project = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'Invoice.lnk'

$electronExe = Join-Path $project 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $electronExe)) {
  Write-Error "Electron executable not found. Run npm install first."
  exit 1
}

$launcher = Join-Path $project 'run-invoice.cmd'
$shortElectron = (cmd /c "for %I in (\"$electronExe\") do @echo %~sI").Trim()
$shortProject = (cmd /c "for %I in (\"$project\") do @echo %~sI").Trim()
"@echo off" | Out-File -FilePath $launcher -Encoding ASCII
$line = '"' + $shortElectron + '" "' + $shortProject + '"'
$line | Out-File -FilePath $launcher -Append -Encoding ASCII

$cmdExe = $env:ComSpec

try {
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $cmdExe
  $shortcut.Arguments = '/c "' + $launcher + '"'
  $shortcut.WorkingDirectory = $project
  try {
    $shortcut.IconLocation = "$electronExe,0"
  } catch {}
  $shortcut.Save()
  Write-Host "Desktop shortcut created: $shortcutPath"
} catch {
  $desktopCmd = Join-Path $desktop 'Invoice.cmd'
  "@echo off" | Out-File -FilePath $desktopCmd -Encoding ASCII
  $line | Out-File -FilePath $desktopCmd -Append -Encoding ASCII
  Write-Host "Shortcut failed, created desktop launcher: $desktopCmd"
}
