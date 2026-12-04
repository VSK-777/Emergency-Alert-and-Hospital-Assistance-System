param(
    [ValidateSet("mysql", "dev", "prod")]
    [string]$Profile = "mysql"
)

$ErrorActionPreference = "Stop"
$RepoRoot = $PSScriptRoot
$BackendDir = Join-Path $RepoRoot "backend"
$FrontendDir = Join-Path $RepoRoot "frontend"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Emergency Alert & Hospital Assistance - Local Dev Launcher" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "Active Backend Profile : $Profile"

if (-not (Get-Command mvn -ErrorAction SilentlyContinue)) {
    throw "Apache Maven ('mvn') was not found on PATH."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "Node.js / npm ('npm') was not found on PATH."
}

if ($Profile -eq "mysql") {
    $mysqlUp = Test-NetConnection -ComputerName "127.0.0.1" -Port 3306 -WarningAction SilentlyContinue
    if (-not $mysqlUp.TcpTestSucceeded) {
        Write-Warning "MySQL does not appear to be listening on localhost:3306. Start your MySQL service before running the backend."
    } else {
        Write-Host "MySQL detected on localhost:3306." -ForegroundColor Green
    }
    if (-not $env:DB_PASSWORD -and -not $env:MYSQL_DATASOURCE_PASSWORD -and -not $env:SPRING_DATASOURCE_PASSWORD) {
        Write-Warning "Neither DB_PASSWORD nor MYSQL_DATASOURCE_PASSWORD is set in the environment. Connecting with an empty password."
    }
}

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "Installing frontend npm dependencies..." -ForegroundColor Yellow
    npm --prefix $FrontendDir install
}

$backendProc = $null
$frontendProc = $null

try {
    Write-Host "`nStarting Spring Boot backend on http://localhost:8080 (profile: $Profile)..." -ForegroundColor Yellow
    $mvnArgs = @("-f", (Join-Path $BackendDir "pom.xml"), "spring-boot:run", "-Dspring-boot.run.profiles=$Profile")
    $backendProc = Start-Process -FilePath "mvn.cmd" -ArgumentList $mvnArgs -WorkingDirectory $BackendDir -NoNewWindow -PassThru

    Write-Host "Waiting for backend API to become ready on http://localhost:8080..." -ForegroundColor Yellow
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        if ($backendProc.HasExited) {
            throw "Backend process exited unexpectedly with code $($backendProc.ExitCode)."
        }
        try {
            $iwrParams = @{
                Uri             = "http://localhost:8080/api/v1/hospitals"
                UseBasicParsing = $true
                TimeoutSec      = 2
            }
            if ($PSVersionTable.PSVersion.Major -ge 7) {
                $iwrParams["NoProxy"] = $true
            }
            $resp = Invoke-WebRequest @iwrParams
            if ($resp.StatusCode -eq 200) {
                $ready = $true
                break
            }
        } catch {
            Start-Sleep -Seconds 2
        }
    }

    if (-not $ready) {
        Write-Warning "Backend did not respond on /api/v1/hospitals within 120s; continuing to launch frontend."
    } else {
        Write-Host "Backend API is ready at http://localhost:8080 (Swagger UI: http://localhost:8080/swagger-ui.html)" -ForegroundColor Green
    }

    Write-Host "`nStarting Vite frontend dev server on http://localhost:5173..." -ForegroundColor Yellow
    $frontendProc = Start-Process -FilePath "npm.cmd" -ArgumentList @("--prefix", $FrontendDir, "run", "dev") -WorkingDirectory $FrontendDir -NoNewWindow -PassThru

    Write-Host "`nLocal Web App is starting!" -ForegroundColor Green
    Write-Host "  Frontend : http://localhost:5173"
    Write-Host "  Backend  : http://localhost:8080"
    Write-Host "  Swagger  : http://localhost:8080/swagger-ui.html"
    Write-Host "`nPress Ctrl+C to stop both servers." -ForegroundColor Cyan

    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        Start-Sleep -Seconds 1
    }
}
finally {
    Write-Host "`nShutting down local servers..." -ForegroundColor Yellow
    if ($frontendProc -and -not $frontendProc.HasExited) {
        & taskkill /PID $frontendProc.Id /T /F 2>$null | Out-Null
    }
    if ($backendProc -and -not $backendProc.HasExited) {
        & taskkill /PID $backendProc.Id /T /F 2>$null | Out-Null
    }
}
