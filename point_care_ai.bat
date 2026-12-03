@echo off
rem Point koi-web's server-side KOI_AI_BASE (AI questionnaire drafting) at <url> (batch 6, prepared, not run by Claude).
rem     E:\Koi\release\point_care_ai.bat https://<tunnel>.trycloudflare.com
rem     E:\Koi\release\revert_care_ai.bat      (back to https://ahsulem--koi-ai.us-east.modal.run)
rem
rem KOI_AI_BASE is read by the Next server at request time (questionnaire-draft.ts aiBase()), but on Modal it lives in the
rem deploy-time secret of koi_web_app.py, so changing it needs a koi-web redeploy. This is the minimal one: same source,
rem same public-build.json, the newest still-fresh rules evidence, only KOI_AI_BASE differs. No rules audit, no koi-ai or
rem koi-emotion deploy. If the evidence is older than 20 h it stops: run go_live.bat instead (it rebuilds the evidence).
setlocal EnableExtensions EnableDelayedExpansion
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"
set "REL=E:\Koi\release"
set "WEB_URL=https://ahsulem--koi-web.us-east.modal.run"
if not defined KOI_MODAL set "KOI_MODAL=E:\Setups\anaconda\envs\koivenv\python.exe -m modal"
set "TARGET=%~1"
if "%TARGET%"=="" (echo usage: point_care_ai.bat https://^<ai base^> & exit /b 2)
if /i not "%TARGET:~0,8%"=="https://" (echo The URL must start with https:// ^(koi_web_app.py refuses anything else^) & exit /b 2)
if "%TARGET:~-1%"=="/" set "TARGET=%TARGET:~0,-1%"

echo [1] %TARGET%/health
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -TimeoutSec 30 '%TARGET%/health'; if ($r.status -ne 'ok') { exit 1 } } catch { exit 1 }" || (echo %TARGET%/health does not answer {"status":"ok"}. Nothing changed. & exit /b 3)

echo [2] newest rules evidence (must be under 20 h old; the server refuses it after 24 h)
set "EVIDENCE="
for /f "delims=" %%D in ('dir /b /ad /o-n "%REL%\.private\run_*" 2^>nul') do if not defined EVIDENCE if exist "%REL%\.private\%%D\verified-rules.json" set "EVIDENCE=%REL%\.private\%%D\verified-rules.json"
if not defined EVIDENCE (echo No verified-rules.json under %REL%\.private. Run go_live.bat. & exit /b 4)
node -e "const e=require(process.argv[1]);const h=(Date.now()-Date.parse(e.verified_at))/36e5;console.log('    '+process.argv[1]+' verified '+e.verified_at+' ('+h.toFixed(1)+' h ago)');process.exit(h>=0&&h<20?0:1)" "%EVIDENCE%" || (echo Evidence too old. Run go_live.bat ^(with KOI_AI_BASE you want, see care_ai_run.md^) instead. & exit /b 4)
if not exist "%REL%\deploy\koi-web\public-build.json" (echo Missing deploy\koi-web\public-build.json ^(made by go_live.bat step 5^). & exit /b 4)

echo [3] redeploy koi-web with KOI_AI_BASE=%TARGET%
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%T"
set "LOGDIR=%REL%\.private\point_ai_%STAMP%"
mkdir "%LOGDIR%" || exit /b 5
cd /d "%REL%"
set "KOI_AI_BASE=%TARGET%"
set "KOI_RULES_EVIDENCE=%EVIDENCE%"
%KOI_MODAL% deploy deploy\koi-web\koi_web_app.py > "%LOGDIR%\deploy_web.log" 2>&1
set "RC=%ERRORLEVEL%"
type "%LOGDIR%\deploy_web.log"
if not "%RC%"=="0" (echo koi-web deploy FAILED rc=%RC%. The previous version stays live. & exit /b 6)
node "%REL%\deploy\modal_urls.cjs" --check "%LOGDIR%\deploy_web.log" "%WEB_URL%" || exit /b 7
node "%REL%\deploy\smoke.cjs" web "%WEB_URL%" || exit /b 8
> "%REL%\.private\care_ai_base_current.txt" echo %TARGET%
echo.
echo koi-web now sends AI drafting to %TARGET%  (recorded in .private\care_ai_base_current.txt; log %LOGDIR%)
endlocal
