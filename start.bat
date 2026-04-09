
@echo off
rem Check if Python is installed
python -c "import sys; exit(sys.version_info < (3,0))" >nul 2>&1
if %errorlevel% neq 0 (
    echo Python 3 could not be found. Please install Python 3 and ensure it's added to your PATH.
    echo Download from: https://www.python.org/downloads/
    pause
    exit /b 1
)

rem Find an available port
set PORT=8000
:find_port
netstat -ano | findstr /R /C:":%PORT%\s" >nul
if %errorlevel% equ 0 (
    set /A PORT+=1
    goto find_port
)

echo Starting local web server on http://localhost:%PORT%/
echo Press Ctrl+C to stop the server.

rem Start Python's simple HTTP server in the background
start python -m http.server %PORT% --bind 127.0.0.1
rem Open the browser
start "" "http://localhost:%PORT%/"

rem Keep the script running to prevent the server from closing immediately
echo.
echo Server is running. Close this window to stop the server.
pause >nul
