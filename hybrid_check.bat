@echo off
rem Care AI health check (final batch 2.4). No keys, no provider calls, read-only:
rem   hybrid_check.bat [public url]
rem   - local koi-ai      http://127.0.0.1:8100/health          (hybrid mode only needs this)
rem   - public AI base    <url>/health  (default: .private\care_ai_base_current.txt, else Modal koi-ai)
rem   - Modal koi-ai      /health/worker (provider, chain, worker on/off, key NAMES configured)
rem   - the recorded mode (care_ai_mode.bat / go_live.bat)
setlocal EnableExtensions
set "REL=E:\Koi\release"
set "AI_URL=https://ahsulem--koi-ai.us-east.modal.run"
set "CUR=hosted (assumed: nothing recorded yet)"
set "BASE=%AI_URL%"
if exist "%REL%\.private\care_ai_mode_current.txt" set /p CUR=<"%REL%\.private\care_ai_mode_current.txt"
if exist "%REL%\.private\care_ai_base_current.txt" set /p BASE=<"%REL%\.private\care_ai_base_current.txt"
if not "%~1"=="" set "BASE=%~1"
echo CARE AI MODE: %CUR%
call :probe "local   http://127.0.0.1:8100/health" "http://127.0.0.1:8100/health"
call :probe "public  %BASE%/health" "%BASE%/health"
echo Modal koi-ai /health/worker:
powershell -NoProfile -Command "try { $w = Invoke-RestMethod -TimeoutSec 30 '%AI_URL%/health/worker'; '  provider={0} chain={1} worker_enabled={2} worker_running={3} keys={4}' -f $w.provider,$w.provider_chain,$w.worker_enabled,$w.worker_running,($w.care_keys_configured -join ',') } catch { '  NOT REACHABLE (' + $_.Exception.GetType().Name + ')' }"
echo.
if /i "%CUR:~0,6%"=="hybrid" (echo Expected in hybrid: local OK, public OK, Modal worker_enabled=False.) else (echo Expected in hosted: public = Modal koi-ai OK, Modal worker_enabled=True, provider=chain. Local may be down.)
endlocal
exit /b 0

:probe
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -TimeoutSec 15 '%~2'; if ($r.status -eq 'ok') { '  OK      %~1' } else { '  BAD     %~1 (status ' + $r.status + ')' } } catch { '  DOWN    %~1 (' + $_.Exception.GetType().Name + ')' }"
exit /b 0
