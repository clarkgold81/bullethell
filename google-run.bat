@echo off
setlocal

:: Extract version and build code from package.json
for /f "usebackq tokens=*" %%a in (`powershell -NoProfile -Command "(Get-Content package.json | ConvertFrom-Json).version"`) do set VERSION=%%a
for /f "usebackq tokens=*" %%a in (`powershell -NoProfile -Command "(Get-Content package.json | ConvertFrom-Json).androidVersionCode"`) do set VERSION_CODE=%%a

echo ==========================================
echo  Starting GOOGLE Deployment: v%VERSION% (Build %VERSION_CODE%)
echo ==========================================

set DIST_WEB=dist\web

echo [1/3] Syncing version...
set "PS_VERSION=%VERSION%"
set "PS_VERSION_CODE=%VERSION_CODE%"

:: Update Config.js
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; (Get-Content js/config/Config.js) -replace 'version:\s*[''\"].*[''\"]', ('version: ' + [char]39 + $v + [char]39) | Set-Content js/config/Config.js -Encoding UTF8"
if errorlevel 1 goto :error_sync

:: Update twa-manifest.json
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $j = Get-Content android/twa-manifest.json | ConvertFrom-Json; $j.appVersionName=$env:PS_VERSION; $j.appVersion=$env:PS_VERSION; $j.appVersionCode=[int]$env:PS_VERSION_CODE; $json = $j | ConvertTo-Json -Depth 10; [System.IO.File]::WriteAllText('android/twa-manifest.json', $json, (New-Object System.Text.UTF8Encoding $false))"
if errorlevel 1 goto :error_sync

:: Update build.gradle
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; $vc=$env:PS_VERSION_CODE; $content = (Get-Content android/app/build.gradle) -replace 'versionCode\s+\d+', ('versionCode ' + $vc) -replace 'versionName\s+[''\"].*[''\"]', ('        versionName ' + [char]34 + $v + [char]34) | Out-String; [System.IO.File]::WriteAllText('android/app/build.gradle', $content.Trim(), (New-Object System.Text.UTF8Encoding $false))"
if errorlevel 1 goto :error_sync

echo [2/3] Building Web (GOOGLE mode)...
if exist "%DIST_WEB%" rd /s /q "%DIST_WEB%"
mkdir "%DIST_WEB%"

call npx vite build --mode google --outDir "%DIST_WEB%" --base "./"
if errorlevel 1 goto :error_build

echo [3/3] Deploying to Firebase Hosting (GOOGLE)...
call firebase deploy --only hosting -P google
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
