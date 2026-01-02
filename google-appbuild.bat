@echo off
setlocal

:: Set Bubblewrap build passwords
set BUBBLEWRAP_KEYSTORE_PASSWORD=golD103401!
set BUBBLEWRAP_KEY_PASSWORD=golD103401!

echo [1/3] Building Android App (GOOGLE)...
pushd android
echo n | call bubblewrap build
if errorlevel 1 (
    popd
    goto :error_android
)
popd

echo [2/3] Installing App...
pushd android
call bubblewrap install
if errorlevel 1 (
    popd
    goto :error_install
)
popd

echo [3/3] Launching App...
adb shell am start -n com.retrogamesstudio.flashdodge/.MyWebViewActivity

echo ==========================================
echo  Android Build and Install Complete! [GOOGLE]
echo ==========================================
pause
exit /b 0

:error_android
echo [ERROR] Android build failed!
pause
exit /b 1

:error_install
echo [ERROR] App installation failed! (Check device connection)
pause
exit /b 1
