@echo off
rem Care end-to-end on the LIVE web (final batch 3.1). Wraps care_e2e.cjs; prepared, never run by Claude.
rem   E:\Koi\release\run_care_e2e.bat
rem - The two password prompts appear in THIS window; typing is hidden; passwords are never written anywhere.
rem - Every result line is shown here AND appended to E:\Koi\reports\care_e2e_out.txt (no tokens, passwords or answers).
rem - Each step is labelled [non-AI] (sign-in, save/confirm/publish/assign, patient open/save/submit, find submission)
rem   or [AI] (AI draft via koi-ai, evaluation job). Non-AI steps prove the care platform even if the AI is down.
rem - It WRITES live demo data on koi-companion-fyp (a questionnaire, version, assignment, submission).
rem Optional: KOI_WEB_URL (default the Modal koi-web), KOI_ENV_FILE (public Firebase name only), KOI_E2E_POLL_SECONDS.
setlocal EnableExtensions
if not defined KOI_WEB_URL set "KOI_WEB_URL=https://ahsulem--koi-web.us-east.modal.run"
if not defined KOI_ENV_FILE set "KOI_ENV_FILE=E:\Koi\web-integrate\repos\koi-backend\nextjs_app\.env.local"
set "KOI_E2E_OUT=E:\Koi\reports\care_e2e_out.txt"
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format s"') do set "STAMP=%%T"
>> "%KOI_E2E_OUT%" echo.
>> "%KOI_E2E_OUT%" echo ===== run_care_e2e %STAMP%  web %KOI_WEB_URL%  (labels: [non-AI] platform checks, [AI] koi-ai checks)
echo Care E2E against %KOI_WEB_URL%. Output also goes to %KOI_E2E_OUT%.
node "%~dp0care_e2e.cjs"
set "RC=%ERRORLEVEL%"
rem Batch 10 (3.1): General User role, read-only (sign-in from E:\Koi\private\demo_logins.txt; nothing printed but statuses).
if exist "E:\Koi\private\demo_logins.txt" (
  >> "%KOI_E2E_OUT%" echo ----- general user role probe ^(read-only^)
  set "KOI_PROBE_ROLES=general"
  node "%~dp0care_role_probe.cjs" >> "%KOI_E2E_OUT%" 2>&1
  if errorlevel 1 set "RC=1"
  echo General User probe written to %KOI_E2E_OUT%
) else (
  echo General User probe skipped: no E:\Koi\private\demo_logins.txt
)
>> "%KOI_E2E_OUT%" echo ===== exit code %RC%
echo Saved: %KOI_E2E_OUT%  (exit code %RC%)
endlocal & exit /b %RC%
