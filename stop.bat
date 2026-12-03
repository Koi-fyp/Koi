@echo off
rem Stop the two always-on exhibit apps (each keeps one container running = constant Modal cost).
rem   koi-web  (Next server)      koi-ai  (AI API + evaluation worker; the worker stops polling Firestore too)
rem Does NOT stop koi-emotion, chat, crisis or speech: those scale to zero on their own after a few idle minutes.
rem Nothing is deleted (secrets, volume koi-ai-data and the deployed code stay). To bring them back, re-run
rem go_live.bat (it redeploys with fresh rules evidence). Safe to re-run: an already-stopped app just reports an error.
setlocal EnableExtensions
if not defined KOI_MODAL set "KOI_MODAL=E:\Setups\anaconda\envs\koivenv\python.exe -m modal"
set "RC=0"
for %%A in (koi-web koi-ai) do (
  echo === stopping %%A
  %KOI_MODAL% app stop %%A || (echo     %%A: stop failed or it was not running & set "RC=1")
)
%KOI_MODAL% app list
exit /b %RC%
