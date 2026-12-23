@echo off
rem Starts OwnPDF on this computer and opens it in your browser. Close this window to stop it.
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
if errorlevel 1 pause
