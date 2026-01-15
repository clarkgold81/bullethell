@echo off
setlocal

:: Extract version and build code from package.json
for /f "usebackq tokens=*" %%a in (`powershell -NoProfile -Command "(Get-Content package.json | ConvertFrom-Json).version"`) do set VERSION=%%a


echo ==========================================
echo  Starting GOOGLE Deployment: v%VERSION%
echo ==========================================

set DIST_WEB=dist\web

echo [1/3] Syncing version...
set "PS_VERSION=%VERSION%"


:: Update Config.js
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; (Get-Content js/config/Config.js) -replace 'version:\s*[''\"].*[''\"]', ('version: ' + [char]39 + $v + [char]39) | Set-Content js/config/Config.js -Encoding UTF8"
if errorlevel 1 goto :error_sync


echo [2/3] Building Web (GOOGLE mode)...
if exist "%DIST_WEB%" rd /s /q "%DIST_WEB%"
mkdir "%DIST_WEB%"

:: Backup and swap .env for Google
if exist .env copy /y .env .env.backup > nul
copy /y .env.google .env > nul

call npx vite build --mode google --outDir "%DIST_WEB%" --base "./"
set BUILD_STATUS=%errorlevel%

:: Restore .env
if exist .env.backup (
    copy /y .env.backup .env > nul
    del .env.backup > nul
)

if %BUILD_STATUS% neq 0 goto :error_build

echo [2.5/3] Post-processing admin.html (remove PWA manifest)...
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; (Get-Content '%DIST_WEB%\admin.html') -replace '\s*<link rel=\"manifest\" href=\"./manifest.webmanifest\">', '' | Set-Content '%DIST_WEB%\admin.html' -Encoding UTF8"
if errorlevel 1 echo [WARNING] Failed to remove manifest from admin.html

echo [3/3] Deploying to Firebase Hosting (GOOGLE)...
call npx firebase deploy --only hosting -P google
if errorlevel 1 goto :error_deploy

echo ==========================================
echo  Deployment Success! (v%VERSION%)
echo ==========================================
exit /b 0

:error_sync
echo [ERROR] Version synchronization failed!
exit /b 1

:error_build
echo [ERROR] Web build failed!
exit /b 1

:error_deploy
echo [ERROR] Firebase deployment failed!
exit /b 1
