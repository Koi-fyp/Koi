@echo off
rem Revert batch 6's Care AI switch (prepared, not run by Claude):
rem   1) koi-web KOI_AI_BASE back to the Modal koi-ai (minimal koi-web redeploy, point_care_ai.bat)
rem   2) koi-ai redeployed with its evaluation worker ON again (KOI_AI_MODAL_WORKER=1, the default)
rem Stop run_local_ai.bat and the tunnel window yourself first (Ctrl+C / close), so only one worker claims jobs.
setlocal EnableExtensions
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"
if not defined KOI_MODAL set "KOI_MODAL=E:\Setups\anaconda\envs\koivenv\python.exe -m modal"
call "%~dp0point_care_ai.bat" https://ahsulem--koi-ai.us-east.modal.run || (echo step 1 failed; koi-web unchanged. & exit /b 1)
call "E:\Koi\release-ai\tools\modal_worker.bat" on || (echo step 2 failed: koi-ai worker state unchanged. & exit /b 2)
echo Reverted: koi-web drafts via Modal koi-ai, Modal worker on.
endlocal
