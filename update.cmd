@echo off
rem Foxreins updater: makes this folder match the latest version on GitHub and stops any leftover server copy.
rem Your secret, settings and audit log are stored elsewhere and are not touched.
rem Note: local edits to files in this folder are replaced by the GitHub version.
cd /d "%~dp0"
echo Fetching the latest Foxreins...
git fetch origin
if errorlevel 1 goto failed
git reset --hard origin/main
if errorlevel 1 goto failed
rem Stop every running Foxreins server copy (matched by its command line), so the new version starts clean.
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*foxreins-server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1
echo.
echo Updated. Now restart Claude (tray icon ^> Quit, then start it again) and any Claude Code windows.
echo Firefox reloads the Foxreins add-on by itself once Claude is back.
pause
exit /b 0
:failed
echo.
echo Update FAILED - see the message above. Nothing was changed.
pause
exit /b 1
