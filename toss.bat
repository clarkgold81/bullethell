@echo off
setlocal

:: Get version from package.json
for /f "usebackq tokens=*" %%a in (`powershell -NoProfile -Command "(Get-Content package.json | ConvertFrom-Json).version"`) do set VERSION=%%a

echo ==========================================
echo  Starting TOSS Build: v%VERSION%
echo ==========================================

:: Clear old build and cache folders to ensure fresh build
if exist dist rd /s /q dist
if exist .granite rd /s /q .granite

echo [1/3] Syncing version...
set "PS_VERSION=%VERSION%"
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; (Get-Content js/config/Config.js) -replace 'version:\s*[''\"].*[''\"]', ('version: ' + [char]39 + $v + [char]39) | Set-Content js/config/Config.js -Encoding UTF8"

echo [2/3] Building Web (TOSS Mode)...
:: Backup and swap .env
if exist .env copy /y .env .env.backup > nul
copy /y .env.toss .env > nul

:: Run build without --mode flag (granite build handles internal vite config)
call npm run build:toss
set BUILD_STATUS=%errorlevel%

:: Restore .env
if exist .env.backup (
    copy /y .env.backup .env > nul
    del .env.backup > nul
)

if %BUILD_STATUS% neq 0 goto :error_build

:: Confirm .ait file creation
if exist flash-dodge.ait (
    echo [Info] Created: flash-dodge.ait
)

echo [3/3] Deploying to TOSS (AIT)...
call npx ait deploy
set DEPLOY_STATUS=%errorlevel%

if %DEPLOY_STATUS% neq 0 goto :error_deploy

echo ==========================================
echo  TOSS Build ^& Deploy Success!
echo ==========================================
exit /b 0

:error_build
echo [ERROR] Web build failed!
exit /b 1

:error_deploy
echo [ERROR] TOSS deployment failed!
exit /b 1

:error_build
echo [ERROR] Web build failed!
exit /b 1