@echo off
echo 🚀 Quick Starting Social Media Platform...
echo.

REM Check if images exist
docker images | findstr "socialmediaplatform" > nul
if %errorlevel% neq 0 (
    echo First time running - building images...
    docker-compose build
) else (
    echo Using existing images...
)

echo Starting containers...
docker-compose up

pause