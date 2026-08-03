@echo off
setlocal
title FDC Gunline DEV WATCH - auto rebuild
echo FDC Gunline DEV WATCH
echo This launcher auto rebuilds/restarts when .xaml/.cs/.csproj changes.
echo Source is watched from this shared folder; build/run uses a local mirror per machine.
echo Keep this window open. Use Gunline.bat only for normal run mode.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Run-Gunline-Watch.ps1"
endlocal
pause
