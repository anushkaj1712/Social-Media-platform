@echo off
echo 🚀 Starting Social Media Platform (Fast Mode)...
echo.

REM Check if images exist
docker images | findstr "socialmediaplatform" > nul
if %errorlevel% equ 0 (
    echo ✅ Using existing images - starting containers...
    docker-compose up
) else (
    echo First time running - building images first...
    echo This will take a few minutes...
    docker-compose build
    docker-compose up
)

pause