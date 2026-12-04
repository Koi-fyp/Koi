@echo off
rem Care AI mode switch (final batch 2.1). Default and recommended: hosted. Wraps the existing scripts, no new deploy logic:
rem   care_ai_mode.bat                 print the current mode and what should be running
rem   care_ai_mode.bat hosted          revert_care_ai.bat: koi-web -> Modal koi-ai, Modal worker ON, hosted Gemini/Groq chain
rem   care_ai_mode.bat hybrid <url>    release-ai\tools\modal_worker.bat off (Modal koi-ai API only), then
rem                                    point_care_ai.bat <url> (koi-web drafts via your laptop through the tunnel URL)
rem Hybrid needs, BEFORE you run it, two windows on this laptop:
rem   1) set AGENTROUTER_API_KEY=...  then  E:\Koi\release-ai\tools\run_local_ai.bat   (agentrouter / deepseek-v4.1-flash)
rem   2) E:\Koi\release-ai\tools\tunnel_ai.bat   (prints TUNNEL URL: https://...)
rem No key is read or printed here. Mode is recorded in .private\care_ai_mode_current.txt (go_live.bat sets hosted).
setlocal EnableExtensions
set "REL=E:\Koi\release"
set "AI_URL=https://ahsulem--koi-ai.us-east.modal.run"
set "MODE=%~1"
if not exist "%REL%\.private" mkdir "%REL%\.private"
if "%MODE%"=="" goto :status
if /i "%MODE%"=="status" goto :status
if /i "%MODE%"=="hosted" goto :hosted
if /i "%MODE%"=="hybrid" goto :hybrid
echo usage: care_ai_mode.bat [status ^| hosted ^| hybrid https://^<tunnel url^>]
exit /b 2

:hosted
echo Switching care AI to HOSTED (koi-web -> %AI_URL%, Modal worker ON, provider chain)...
call "%REL%\revert_care_ai.bat" || (echo care_ai_mode hosted: FAILED at the step above. & exit /b 3)
> "%REL%\.private\care_ai_mode_current.txt" echo hosted
echo.
echo Now: stop run_local_ai.bat and the "koi-ai tunnel" window on the laptop if they are running (Ctrl+C / close),
echo so only the Modal worker claims evaluation jobs. Nothing needs to run locally in hosted mode.
goto :status

:hybrid
set "TARGET=%~2"
if "%TARGET%"=="" (echo usage: care_ai_mode.bat hybrid https://^<tunnel url^>   ^(from tunnel_ai.bat^) & exit /b 2)
echo [hybrid 1] local koi-ai on http://127.0.0.1:8100/health
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -TimeoutSec 5 http://127.0.0.1:8100/health; if ($r.status -ne 'ok') { exit 1 } } catch { exit 1 }" || (
  echo Local koi-ai is not answering. Start it first, then the tunnel, then run this again. Nothing changed.
  echo   window 1:  set AGENTROUTER_API_KEY=...   then   E:\Koi\release-ai\tools\run_local_ai.bat
  echo   window 2:  E:\Koi\release-ai\tools\tunnel_ai.bat
  exit /b 3
)
echo [hybrid 2] Modal koi-ai worker OFF (so only the laptop worker claims jobs)
call "E:\Koi\release-ai\tools\modal_worker.bat" off || (echo FAILED: Modal worker state unchanged; koi-web unchanged. & exit /b 4)
echo [hybrid 3] koi-web drafts via %TARGET%
call "%REL%\point_care_ai.bat" %TARGET% || (
  echo FAILED to point koi-web at %TARGET%. Drafting still goes to Modal koi-ai; evaluations run on the laptop worker.
  echo To go back fully: care_ai_mode.bat hosted
  > "%REL%\.private\care_ai_mode_current.txt" echo hybrid-partial
  exit /b 5
)
> "%REL%\.private\care_ai_mode_current.txt" echo hybrid
goto :status

:status
set "CUR=hosted (assumed: nothing recorded yet)"
set "BASE=%AI_URL%"
set "CHAIN=gemini,groq"
if exist "%REL%\.private\care_ai_mode_current.txt" set /p CUR=<"%REL%\.private\care_ai_mode_current.txt"
if exist "%REL%\.private\care_ai_base_current.txt" set /p BASE=<"%REL%\.private\care_ai_base_current.txt"
if exist "%REL%\.private\care_ai_chain_current.txt" set /p CHAIN=<"%REL%\.private\care_ai_chain_current.txt"
echo.
echo ACTIVE CARE AI MODE: %CUR%
echo   koi-web AI base: %BASE%
echo   hosted chain (Modal koi-ai): %CHAIN%
if /i "%CUR:~0,6%"=="hybrid" (
  echo   must be running on this laptop: run_local_ai.bat ^(agentrouter, deepseek-v4.1-flash^) and tunnel_ai.bat
  echo   back to hosted: care_ai_mode.bat hosted
) else (
  echo   nothing to start locally; Modal koi-ai runs drafting and the evaluation worker
  echo   switch to the laptop: care_ai_mode.bat hybrid https://^<tunnel url^>
)
echo   live check: E:\Koi\release\hybrid_check.bat
endlocal
exit /b 0
