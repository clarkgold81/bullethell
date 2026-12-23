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
if exist flash-dodge.ait del /f /q flash-dodge.ait

echo [1/3] Syncing version...
set "PS_VERSION=%VERSION%"
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; (Get-Content js/config/Config.js -Encoding UTF8) -replace 'version:\s*[''\"].*[''\"]', ('version: ' + [char]39 + $v + [char]39) | Set-Content js/config/Config.js -Encoding UTF8"

:: Backup and swap .env
if exist .env copy /y .env .env.backup > nul
copy /y .env.toss .env > nul

:: Load environment variables from .env for the current batch session
:: This also skips comment lines starting with #
for /f "usebackq tokens=1,2 delims==" %%i in (`type .env ^| findstr /v "^#"`) do (
    if not "%%i"=="" (
        set "%%i=%%j"
    )
)

echo [2/3] Building Web (TOSS Mode)...
call npx vite build --mode toss
set BUILD_STATUS=%errorlevel%
if %BUILD_STATUS% equ 0 (
    call npx ait build
    set BUILD_STATUS=%errorlevel%
)

:: Restore .env
if exist .env.backup (
    copy /y .env.backup .env > nul
    del .env.backup > nul
)

if %BUILD_STATUS% neq 0 (
    echo [ERROR] Web build failed!
    exit /b 1
)

:: Confirm .ait file creation
if exist flash-dodge.ait (
    echo [Info] Created: flash-dodge.ait
)

echo [3/3] Deploying to TOSS (AIT)...
powershell -NoProfile -Command "$ErrorActionPreference = 'SilentlyContinue'; $k = (Get-Content .env.toss | Select-String '^AIT_API_KEY=' | ForEach-Object { $_.ToString().Split('=', 2)[1].Trim() }); if ($k) { npx ait deploy --api-key $k } else { npx ait deploy }"
set DEPLOY_STATUS=%errorlevel%

if %DEPLOY_STATUS% neq 0 goto :error_deploy

echo ==========================================
echo  TOSS Build and Deploy Success!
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
