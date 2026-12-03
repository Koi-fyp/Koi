@echo off
if "%~1"==":ping" (shift & goto :ping)
rem ===========================================================================================================
rem Warm the GPU/CPU model services before a demo: one GET /health per service (no token, no data sent).
rem   warm.bat          one pass
rem   warm.bat loop     ping every 4 minutes until you close the window (keeps containers from scaling down;
rem                     each warm container costs Modal GPU/CPU time while it stays up)
rem Does a ping load the model?  All four services load their models in @modal.enter, which Modal runs before the
rem container answers ANY request, so a cold /health waits for the full load (30 s to a few minutes):
rem   chat     YES: vLLM engine + weights load at start; the first real reply is still slower (CUDA warm-up).
rem   crisis   YES: models load AND it runs a warm-up inference at start, so the first real request is fast.
rem   speech   YES: Piper voices load at start (CPU).
rem   emotion  YES: text, sentiment, voice, Whisper and face models load at start, then one synthetic warm-up
rem            inference per model runs (timings on /health "warmup"), so the first real analysis is not cold.
rem   A ping does NOT keep a container alive past its scale-down window (chat 5 min, crisis 15, speech 5,
rem   emotion 5): use "loop" during the exhibit, or deploy with KOI_MIN_CONTAINERS=1.
rem URLs: derived like go_live.bat from the NEXT_PUBLIC_KOI_API_BASE host in KOI_ENV_FILE
rem   (https://<workspace>--<label>.<suffix>; suffix = everything after the first dot, e.g. us-east.modal.run).
rem   Overrides: KOI_MODAL_WORKSPACE, KOI_MODAL_SUFFIX, or any of KOI_CHAT_URL KOI_CRISIS_URL KOI_SPEECH_URL
rem   KOI_EMOTION_URL KOI_AI_URL KOI_WEB_URL directly.
rem ===========================================================================================================
setlocal EnableExtensions
where curl >nul 2>&1 || (echo curl not found & exit /b 1)
if not defined KOI_ENV_FILE set "KOI_ENV_FILE=E:\Koi\web-final\repos\koi-backend\nextjs_app\.env.local"
if not exist "%KOI_ENV_FILE%" (echo Missing env file: %KOI_ENV_FILE% ^(set KOI_ENV_FILE^) & exit /b 1)
node "%~dp0deploy\modal_urls.cjs" "%KOI_ENV_FILE%" "%TEMP%\koi_warm_urls.cmd" || exit /b 1
call "%TEMP%\koi_warm_urls.cmd"
if not defined KOI_CHAT_URL set "KOI_CHAT_URL=%CHAT_URL%"
if not defined KOI_CRISIS_URL set "KOI_CRISIS_URL=%CRISIS_URL%"
if not defined KOI_SPEECH_URL set "KOI_SPEECH_URL=%SPEECH_URL%"
if not defined KOI_EMOTION_URL set "KOI_EMOTION_URL=%EMO_URL%"
if not defined KOI_AI_URL set "KOI_AI_URL=%AI_URL%"
if not defined KOI_WEB_URL set "KOI_WEB_URL=%WEB_URL%"
echo   chat %KOI_CHAT_URL%
echo   crisis %KOI_CRISIS_URL%
echo   speech %KOI_SPEECH_URL%
echo   emotion %KOI_EMOTION_URL%
echo   ai %KOI_AI_URL%

:pass
set "FAILED=0"
echo [%TIME%] warming (a cold service can take minutes; pings run in parallel)
start "" /b cmd /c call "%~f0" :ping chat "%KOI_CHAT_URL%"
start "" /b cmd /c call "%~f0" :ping crisis "%KOI_CRISIS_URL%"
start "" /b cmd /c call "%~f0" :ping speech "%KOI_SPEECH_URL%"
start "" /b cmd /c call "%~f0" :ping ai "%KOI_AI_URL%"
call :ping emotion "%KOI_EMOTION_URL%"
if /i "%~1"=="loop" (timeout /t 240 /nobreak >nul & goto :pass)
rem give the parallel pings time to print before the window returns
timeout /t 5 /nobreak >nul
exit /b 0

:ping
rem internal: <name> <url>
set "CODE=000"
for /f %%C in ('curl -s -o NUL -w "%%{http_code}" --max-time 600 "%~2/health"') do set "CODE=%%C"
if "%CODE%"=="200" (echo   %~1  warm  HTTP 200) else (echo   %~1  NOT READY  HTTP %CODE%  %~2)
exit /b 0
