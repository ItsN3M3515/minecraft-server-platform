@echo off
rem Starts the website on Windows. Double-click it.
rem Uses Node.js 24 or newer. Without it, a copy from nodejs.org is placed in the folder ".node" here.
setlocal
title Minecraft website
cd /d "%~dp0"
set "VERSION=24.24.0"
if not exist "server\main.mjs" (
  echo Extract the ZIP first: right-click it, then Extract All. Open start.bat in the new folder.
  goto failed
)
set "NODE=node"
call :check
if not errorlevel 1 goto run
set "NODE=%~dp0.node\node.exe"
call :check
if not errorlevel 1 goto run

set "NAME=win-x64"
set "SUM=97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" (
  set "NAME=win-arm64"
  set "SUM=e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f"
)
echo Downloading Node.js %VERSION% (only the first time)...
if exist ".node-new" rmdir /s /q ".node-new"
mkdir ".node-new" || goto failed
curl.exe -fL --progress-bar -o ".node-new\node.zip" "https://nodejs.org/dist/v%VERSION%/node-v%VERSION%-%NAME%.zip"
if errorlevel 1 goto nodownload
certutil -hashfile ".node-new\node.zip" SHA256 | findstr /i /x "%SUM%" >nul
if errorlevel 1 (
  echo The download is not the expected file. Nothing was installed.
  rmdir /s /q ".node-new"
  goto failed
)
tar.exe -xf ".node-new\node.zip" -C ".node-new"
if errorlevel 1 goto nodownload
if exist ".node" rmdir /s /q ".node"
move ".node-new\node-v%VERSION%-%NAME%" ".node" >nul || goto nodownload
rmdir /s /q ".node-new"
call :check
if errorlevel 1 goto nodownload

:run
set "WHAT=%~1"
if "%WHAT%"=="" set "WHAT=go"
"%NODE%" --disable-warning=ExperimentalWarning server\main.mjs %WHAT%
if errorlevel 1 goto failed
exit /b 0

:check
"%NODE%" -e "process.exit(parseInt(process.versions.node)>=24?0:1)" >nul 2>nul
exit /b %errorlevel%

:nodownload
echo Node.js could not be installed. Install version 24 or newer from https://nodejs.org, then start this again.
:failed
echo.
pause
exit /b 1
