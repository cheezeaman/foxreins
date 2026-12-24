@echo off
rem Foxreins updater: makes this folder match the latest version on GitHub and stops every
rem running Foxreins server copy. Your secret, settings and audit log are stored elsewhere
rem and are not touched. Local edits to files in this folder are replaced.
cd /d "%~dp0"
echo Fetching the latest Foxreins...
git fetch origin
if errorlevel 1 goto failed
rem Everything below is one block: Windows reads the whole block before running it, which keeps
rem this script safe even though "git reset" replaces this very file while it runs.
(
  git reset --hard origin/main || goto failed
  powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*foxreins-server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1
  echo.
  echo Updated. Now restart Claude ^(tray icon ^> Quit, then start it again^) and any Claude Code windows.
  echo Firefox reloads the Foxreins add-on by itself once Claude is back.
  pause
  exit /b 0
)
:failed
echo.
echo Update FAILED - see the message above.
pause
exit /b 1
