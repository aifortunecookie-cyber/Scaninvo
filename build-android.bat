@echo off
echo ========================================================
echo   Scaninvo Android Release Build (APK & AAB)
echo ========================================================

set JAVA_HOME=C:\Program Files\Android\Android Studio\jbr
set PATH=%JAVA_HOME%\bin;%PATH%

echo [1/3] Building Web Assets...
call npm run build
if %errorlevel% neq 0 (
    echo Error during web build!
    pause
    exit /b %errorlevel%
)

echo [2/3] Syncing Capacitor Android Project...
call npx cap sync android
if %errorlevel% neq 0 (
    echo Error during Capacitor sync!
    pause
    exit /b %errorlevel%
)

echo [3/3] Compiling Signed Release APK and Bundle (AAB)...
cd android
call gradlew.bat assembleRelease bundleRelease
if %errorlevel% neq 0 (
    echo Error during Gradle build!
    cd ..
    pause
    exit /b %errorlevel%
)
cd ..

echo ========================================================
echo   BUILD COMPLETED SUCCESSFULLY!
echo ========================================================
echo   Signed APK: android\app\build\outputs\apk\release\app-release.apk
echo   Signed AAB: android\app\build\outputs\bundle\release\app-release.aab
echo ========================================================
pause
