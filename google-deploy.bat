@echo off
setlocal

:: Automatically bump patch version (e.g. 1.5.3 -> 1.5.4)
echo Bumping patch version...
call npm version patch --no-git-tag-version > nul
if errorlevel 1 (
    echo [ERROR] Failed to bump version in package.json!
    exit /b 1
)

:: Extract bumped version from package.json
for /f "usebackq tokens=*" %%a in (`powershell -NoProfile -Command "(Get-Content package.json | ConvertFrom-Json).version"`) do set VERSION=%%a


echo ==========================================
echo  Starting GOOGLE Deployment: v%VERSION%
echo ==========================================

set DIST_WEB=dist\web

echo [1/3] Syncing version...
set "PS_VERSION=%VERSION%"


:: Update Config.js
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $v=$env:PS_VERSION; (Get-Content js/config/Config.js -Encoding UTF8) -replace 'version:\s*[''\"].*[''\"]', ('version: ' + [char]39 + $v + [char]39) | Set-Content js/config/Config.js -Encoding UTF8"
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
node -e "try { const fs = require('fs'); const p = 'dist/web/admin.html'; const c = fs.readFileSync(p, 'utf8').replace(/\s*<link rel=\"manifest\" href=\"\.\/manifest\.webmanifest\">/, ''); fs.writeFileSync(p, c, 'utf8'); } catch(e) { console.error(e); process.exit(1); }"
if errorlevel 1 goto :error_build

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
