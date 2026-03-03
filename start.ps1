# PowerShell script for Windows
Write-Host "========================================" -ForegroundColor Blue
Write-Host "🚀 Starting Social Media Microservices Platform" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Blue
Write-Host ""

# Function to print status
function Write-Status {
    param([string]$Message)
    Write-Host "➜ $Message" -ForegroundColor Yellow
}

function Write-Success {
    param([string]$Message)
    Write-Host "✅ $Message" -ForegroundColor Green
}

function Write-Error {
    param([string]$Message)
    Write-Host "❌ $Message" -ForegroundColor Red
}

# Get the directory where this script is located
$ScriptPath = $MyInvocation.MyCommand.Path
$ScriptDir = Split-Path $ScriptPath -Parent
Set-Location $ScriptDir

Write-Status "Working directory: $ScriptDir"

# Check if Docker is running
Write-Status "Checking if Docker is running..."
try {
    $dockerVersion = docker version --format '{{.Server.Version}}' 2>$null
    if ($dockerVersion) {
        Write-Success "Docker is running (version: $dockerVersion)"
    } else {
        throw "Docker not responding"
    }
} catch {
    Write-Error "Docker is not running. Please start Docker Desktop first."
    Write-Host "Press any key to exit..."
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

# Check if docker-compose.yml exists
if (-not (Test-Path "docker-compose.yml")) {
    Write-Error "docker-compose.yml not found in current directory"
    Write-Host "Press any key to exit..."
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

# Stop any existing containers
Write-Status "Stopping any existing containers..."
docker-compose down 2>$null
Write-Success "Containers stopped"

# Build and start containers
Write-Status "Building and starting Docker containers..."
Write-Host "This may take several minutes on first run..." -ForegroundColor Yellow
docker-compose up --build

# Note: The script will wait here until you press Ctrl+C to stop the containers