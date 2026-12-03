@echo off
rem Set the examiner_2026 account passwords on koi-companion-fyp (hidden prompt, Admin SDK).
rem   set_live_passwords.bat            prompt per account (empty = skip), then report state
rem   set_live_passwords.bat --report   report disabled / emailVerified only, change nothing
rem Inputs: KOI_SA_FILE (default E:\Koi\private\koi-service-account.json), KOI_EXAMINER_MANIFEST (optional),
rem         KOI_OPERATOR_UID or KOI_OPERATOR_EMAIL for the operator account (it is not in the manifest).
rem Passwords are never printed, logged or stored.
setlocal EnableExtensions
if not defined KOI_SA_FILE set "KOI_SA_FILE=E:\Koi\private\koi-service-account.json"
if not exist "%KOI_SA_FILE%" (echo Missing service account file: %KOI_SA_FILE% & exit /b 1)
where node >nul 2>&1 || (echo node not found & exit /b 1)
node "%~dp0set_live_passwords.cjs" %*
set "RC=%ERRORLEVEL%"
endlocal & exit /b %RC%
