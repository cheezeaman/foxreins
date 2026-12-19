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
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8765" ^| findstr "LISTENING"') do taskkill /PID %%p /F >nul 2>&1
echo.
echo Updated. Now restart Claude (tray icon ^> Quit, then start it again).
echo Firefox reloads the Foxreins add-on by itself once Claude is back.
pause
exit /b 0
:failed
echo.
echo Update FAILED - see the message above. Nothing was changed.
pause
exit /b 1
