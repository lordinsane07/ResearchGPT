# ==============================================================================
# ResearchGPT — Master Start Script (Windows)
# Starts Redis (via WSL), ML Service, Backend, and Frontend automatically
# ==============================================================================

Write-Host "🚀 Starting ResearchGPT..." -ForegroundColor Cyan

# 1. Start Backend (Node.js)
Write-Host "[1/3] Starting Backend Server (Port 3001)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd backend; npm run dev"

# 2. Start ML Service (Python / FastAPI)
Write-Host "[2/3] Starting ML Agents (Port 8000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd ml_service; ..\.venv\Scripts\Activate.ps1; uvicorn main:app --reload"

# 3. Start Frontend (React / Vite)
Write-Host "[3/3] Starting Web Frontend (Port 5173)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd frontend; npm run dev"

Write-Host "✅ All services are booting up in separate terminal windows!" -ForegroundColor Green
Write-Host "🌐 The web app will be available at: http://localhost:5173" -ForegroundColor Cyan
Write-Host "To stop the servers later, just close the terminal windows that popped up." -ForegroundColor Gray
