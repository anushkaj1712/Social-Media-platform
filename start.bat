@echo off
echo 🚀 Starting Social Media Platform...
echo.

REM Check if Docker is running
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Docker is not running. Please start Docker Desktop first.
    pause
    exit /b 1
)

echo ✅ Docker is running
echo.
echo 🐳 Building and starting containers...
echo This may take several minutes on first run...
echo.

docker-compose up --build

pause