@echo off
rem ===========================================================================================================
rem KOI exhibit go-live (release/exhibit). Run from cmd:   E:\Koi\release\go_live.bat
rem   1 fresh read-only rules audit of koi-companion-fyp     (scripts\web5-cloud-audit.cjs)
rem   2 exact-source rules test on isolated emulators        (scripts\web5-rules-security-live.cjs)
rem   3 rules evidence (valid 24 h)                           (scripts\web5-rules-evidence.cjs)
rem   4 local reviewed-production config check                (scripts\web5-cloud-env.ps1, as demo.bat cloud)
rem   5 public build env: allowlisted NEXT_PUBLIC_* only, polling nav 60 s / open thread 4 s (count-only head, ~2 reads, ~1,800 reads/h) / unread 30 s (batch 5)
rem   6 deploy koi-web  + smoke      7 deploy koi-ai + smoke      8 deploy koi-emotion (last) + smoke
rem Stops at the first failure. Safe to re-run: every run writes a NEW folder under E:\Koi\release\.private\.
rem It never prints secret values. Inputs (set before running, or accept the defaults):
rem   KOI_MODAL_WORKSPACE  optional  Modal workspace (default: the part before "--" in the NEXT_PUBLIC_KOI_API_BASE host)
rem   KOI_MODAL_SUFFIX     optional  URL suffix (default: everything after the first dot of that host, e.g. us-east.modal.run)
rem   Every URL is https://<workspace>--<label>.<suffix>. After each modal deploy the URL modal printed is compared
rem   with the expected one and the run stops if they differ.
rem   KOI_SA_FILE          service-account JSON of koi-companion-fyp  (default E:\Koi\private\koi-service-account.json)
rem   KOI_CURSOR_KEY_FILE  cursor signing key file                    (default E:\Koi\private\cursor_key.txt)
rem   KOI_ENV_FILE         local env file with the NEXT_PUBLIC_* values (default web-final nextjs_app\.env.local)
rem   KOI_MODAL            Modal CLI                                  (default koivenv python -m modal)
rem Modal secrets that must already exist (create once, see E:\Koi\reports\batch2.md):
rem   firebase-service-account (SERVICE_ACCOUNT_JSON), koi-web (KOI_PLATFORM_CURSOR_SIGNING_KEY),
rem   koi-care-llm (KOI_CARE_GEMINI_KEY, KOI_CARE_GEMINI_KEY_2, KOI_CARE_GROQ_KEY; hosted care AI, final batch)
rem   KOI2_PROVIDER_CHAIN  optional  hosted care-AI order for koi-ai: gemini,groq (default) or groq,gemini. If unset, the
rem                        order last chosen with use_chain.bat (.private\care_ai_chain_current.txt) is kept.
rem   go_live.bat dry      DRY RUN: preflight + print the deploy plan (care-AI chain, worker ON); deploys nothing.
rem Final batch: koi-ai is always deployed with its Modal evaluation worker ON (KOI_AI_MODAL_WORKER=1) and the hosted
rem provider chain, and koi-web points at Modal koi-ai, so a go_live never undoes hosted care AI.
rem ===========================================================================================================
setlocal EnableExtensions
rem modal output is redirected to a log; without UTF-8 the Python CLI crashes on build output such as Next's "\u25b2" (cp1252).
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"
set "REL=E:\Koi\release"
set "APP=%REL%\repos\koi-backend\nextjs_app"
set "AIREPO=E:\Koi\release-ai"
set "EMODIR=E:\Koi\backend-emotion\repos\koi-ai-engine\deploy\emotion"
if not defined KOI_SA_FILE set "KOI_SA_FILE=E:\Koi\private\koi-service-account.json"
if not defined KOI_CURSOR_KEY_FILE set "KOI_CURSOR_KEY_FILE=E:\Koi\private\cursor_key.txt"
if not defined KOI_ENV_FILE set "KOI_ENV_FILE=E:\Koi\web-final\repos\koi-backend\nextjs_app\.env.local"
if not defined KOI_MODAL set "KOI_MODAL=E:\Setups\anaconda\envs\koivenv\python.exe -m modal"
if not defined KOI2_PROVIDER_CHAIN if exist "%REL%\.private\care_ai_chain_current.txt" set /p KOI2_PROVIDER_CHAIN=<"%REL%\.private\care_ai_chain_current.txt"
if not defined KOI2_PROVIDER_CHAIN set "KOI2_PROVIDER_CHAIN=gemini,groq"
set "CHAIN_OK="
for %%C in ("gemini,groq" "groq,gemini" "gemini" "groq") do if /i "%KOI2_PROVIDER_CHAIN%"==%%C set "CHAIN_OK=1"
if not defined CHAIN_OK (echo KOI2_PROVIDER_CHAIN must be gemini,groq or groq,gemini ^(or one of them^) & goto :fail)
set "DRYRUN="
if /i "%~1"=="dry" set "DRYRUN=1"

echo [0] preflight
for %%V in (FIRESTORE_EMULATOR_HOST FIREBASE_AUTH_EMULATOR_HOST NEXT_PUBLIC_KOI_PLATFORM_AUTH_EMULATOR_URL KOI2_ALLOW_LIVE_PROJECT KOI2_ENV_ACK) do if defined %%V (echo %%V is set in this window. Use a clean cmd window. & goto :fail)
for %%F in ("%KOI_SA_FILE%" "%KOI_CURSOR_KEY_FILE%" "%KOI_ENV_FILE%") do if not exist %%F (echo Missing file: %%~F & goto :fail)
node "%REL%\deploy\koi-web\extract_public_env.cjs" --check "%KOI_ENV_FILE%" || goto :fail
node "%REL%\deploy\modal_urls.cjs" "%KOI_ENV_FILE%" "%TEMP%\koi_modal_urls.cmd" || goto :fail
call "%TEMP%\koi_modal_urls.cmd"
echo.
echo     FIREBASE AUTHORIZED DOMAIN (Firebase console ^> Authentication ^> Settings ^> Authorized domains):
echo         %KOI_AUTH_DOMAIN%
echo.
where node >nul 2>&1 || (echo node not found & goto :fail)
where firebase >nul 2>&1 || (echo firebase CLI not found & goto :fail)
where java >nul 2>&1 || (echo java not found ^(needed by the Firestore emulator^) & goto :fail)
%KOI_MODAL% --version >nul 2>&1 || (echo Modal CLI not usable: %KOI_MODAL% & goto :fail)
%KOI_MODAL% secret list > "%TEMP%\koi_modal_secrets.txt" 2>&1 || (echo modal secret list failed ^(run: %KOI_MODAL% setup^) & goto :fail)
for %%S in (firebase-service-account koi-web koi-care-llm) do findstr /C:"%%S" "%TEMP%\koi_modal_secrets.txt" >nul || (echo Modal secret %%S is missing & goto :fail)
if defined DRYRUN goto :dryrun
if not exist "%APP%\node_modules" (pushd "%APP%" & call npm ci --no-audit --no-fund || (popd & goto :fail) & popd)

for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%T"
set "RUN=%REL%\.private\run_%STAMP%"
mkdir "%RUN%" || goto :fail
echo     run folder %RUN%
echo     web %WEB_URL%   ai %AI_URL%   emotion %EMO_URL%

cd /d "%APP%"
echo [1] fresh read-only rules audit of koi-companion-fyp
node scripts\web5-cloud-audit.cjs "%KOI_SA_FILE%" "%RUN%\audit" || goto :fail
rem The only tolerated blocker is the exact indexes-read text (index listing IAM); every other blocker still stops the run.
node -e "const a=require(process.argv[1]);const ok='indexes read unavailable; verify permissions/configuration separately.';const other=a.blockers.filter(b=>b!==ok);if(a.live_release_verified!==true||other.length){console.error('audit blockers: '+a.blockers.join(' | '));process.exit(1)}if(a.blockers.length)console.log('    WARNING tolerated audit blocker: '+ok)" "%RUN%\audit\audit.json" || goto :fail

echo [2] exact-source rules test (isolated emulators, offline guard)
mkdir "%RUN%\rulestest" || goto :fail
node -e "const fs=require('fs'),p=require('path');const [src,dir,pub]=process.argv.slice(1);const c=JSON.parse(fs.readFileSync(src,'utf8'));c.firestore.rules=p.resolve(pub);c.firestore.indexes=p.join(dir,'firestore.indexes.json');fs.writeFileSync(p.join(dir,'firestore.indexes.json'),'{\"indexes\":[],\"fieldOverrides\":[]}\n');fs.writeFileSync(p.join(dir,'firebase.json'),JSON.stringify(c,null,2))" "dev\web5-reference\firebase.json" "%RUN%\rulestest" "%RUN%\audit\published.rules" || goto :fail
setlocal
set "FIREBASE_ADMIN_SDK="
set "GOOGLE_APPLICATION_CREDENTIALS="
set "KOI_PLATFORM_FIREBASE_PROJECT_ID=demo-koi-web5-local"
set "FIRESTORE_EMULATOR_HOST=127.0.0.1:5480"
set "FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:5499"
rem The offline guard below also applies to the firebase CLI, so it cannot download the Firestore emulator jar here.
rem Use a jar already in the firebase CLI cache (FIRESTORE_EMULATOR_BINARY_PATH is a firebase-tools override).
set "KOI_FBEMU=%USERPROFILE%\.cache\firebase\emulators"
if defined FIREBASE_EMULATORS_PATH set "KOI_FBEMU=%FIREBASE_EMULATORS_PATH%"
if not defined FIRESTORE_EMULATOR_BINARY_PATH for %%J in ("%KOI_FBEMU%\cloud-firestore-emulator-v*.jar") do set "FIRESTORE_EMULATOR_BINARY_PATH=%%~fJ"
if not defined FIRESTORE_EMULATOR_BINARY_PATH (echo No cached Firestore emulator jar in %KOI_FBEMU%. Run once in a normal window: firebase setup:emulators:firestore & endlocal & goto :fail)
echo     Firestore emulator jar: %FIRESTORE_EMULATOR_BINARY_PATH%
set "NODE_OPTIONS=--require=%APP:\=/%/scripts/web5-network-guard.cjs"
set "NEXT_TELEMETRY_DISABLED=1"
call firebase emulators:exec --only auth,firestore --project demo-koi-web5-local --config "%RUN%\rulestest\firebase.json" "node scripts/web5-rules-security-live.cjs %RUN:\=/%/audit/published.rules %RUN:\=/%/rules-test.json"
if errorlevel 1 (endlocal & goto :fail)
endlocal
if not exist "%RUN%\rules-test.json" (echo rules test produced no report & goto :fail)

echo [3] rules evidence (expires 24 h after step 1; the web server re-checks it on every platform request)
node scripts\web5-rules-evidence.cjs "%RUN%\audit\audit.json" "%RUN%\rules-test.json" "%RUN%\verified-rules.json" || goto :fail

echo [4] local reviewed-production configuration check (no cloud writes)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:KOI_PLATFORM_CURSOR_SIGNING_KEY=(Get-Content -LiteralPath '%KOI_CURSOR_KEY_FILE%' -Raw).Trim(); . .\scripts\web5-cloud-env.ps1 -ServiceAccountFile '%KOI_SA_FILE%' -RulesEvidenceFile '%RUN%\verified-rules.json'" || goto :fail

echo [5] public build env (allowlisted NEXT_PUBLIC_* names only; values not printed)
node "%REL%\deploy\koi-web\extract_public_env.cjs" "%KOI_ENV_FILE%" "%REL%\deploy\koi-web\public-build.json" "NEXT_PUBLIC_KOI_EMOTION_BASE=%EMO_URL%" "NEXT_PUBLIC_KOI_PLATFORM_NAV_POLL_MS=60000" "NEXT_PUBLIC_KOI_PLATFORM_MESSAGE_POLL_MS=4000" "NEXT_PUBLIC_KOI_PLATFORM_UNREAD_POLL_MS=30000" "NEXT_PUBLIC_KOI_PLATFORM_NOTIFICATION_POLL_MS=12000" || goto :fail

echo [6] deploy koi-web (production build inside the Modal image; one container)
cd /d "%REL%"
setlocal
set "KOI_AI_BASE=%AI_URL%"
set "KOI_RULES_EVIDENCE=%RUN%\verified-rules.json"
echo     deploying (modal output is saved, then shown when it finishes)
%KOI_MODAL% deploy deploy\koi-web\koi_web_app.py > "%RUN%\deploy_web.log" 2>&1
set "DEPLOY_RC=%ERRORLEVEL%"
type "%RUN%\deploy_web.log"
if not "%DEPLOY_RC%"=="0" (endlocal & goto :fail)
endlocal
node "%REL%\deploy\modal_urls.cjs" --check "%RUN%\deploy_web.log" "%WEB_URL%" || goto :fail
node deploy\smoke.cjs web "%WEB_URL%" || goto :fail

echo [7] deploy koi-ai (API + continuous worker on the live project)
cd /d "%AIREPO%"
setlocal
set "KOI_WEB_ORIGIN=%WEB_URL%"
set "KOI_AI_MODAL_WORKER=1"
echo     care AI: hosted chain %KOI2_PROVIDER_CHAIN%, Modal evaluation worker ON
echo     deploying (modal output is saved, then shown when it finishes)
%KOI_MODAL% deploy deploy\modal\koi_ai_app.py > "%RUN%\deploy_ai.log" 2>&1
set "DEPLOY_RC=%ERRORLEVEL%"
type "%RUN%\deploy_ai.log"
if not "%DEPLOY_RC%"=="0" (endlocal & goto :fail)
endlocal
node "%REL%\deploy\modal_urls.cjs" --check "%RUN%\deploy_ai.log" "%AI_URL%" || goto :fail
node "%REL%\deploy\smoke.cjs" ai "%AI_URL%" || goto :fail

echo [8] deploy koi-emotion (last; scales to zero, first request is a cold start)
cd /d "%EMODIR%"
setlocal
set "KOI_CORS_ORIGINS=%WEB_URL%"
set "KOI_FIREBASE_SECRET=firebase-service-account"
echo     deploying (modal output is saved, then shown when it finishes)
%KOI_MODAL% deploy emotion_app.py > "%RUN%\deploy_emotion.log" 2>&1
set "DEPLOY_RC=%ERRORLEVEL%"
type "%RUN%\deploy_emotion.log"
if not "%DEPLOY_RC%"=="0" (endlocal & goto :fail)
endlocal
node "%REL%\deploy\modal_urls.cjs" --check "%RUN%\deploy_emotion.log" "%EMO_URL%" || goto :fail
node "%REL%\deploy\smoke.cjs" emotion "%EMO_URL%" "%WEB_URL%" || goto :fail

echo.
echo GO-LIVE COMPLETE  %STAMP%
echo   web      %WEB_URL%        (emotion lab: %WEB_URL%/emotion-lab)
echo   ai       %AI_URL%
echo   emotion  %EMO_URL%
echo   care AI hosted: chain %KOI2_PROVIDER_CHAIN%, Modal worker ON, koi-web drafts via koi-ai
echo   Rules evidence expires 24 h after step 1: re-run this script before then.
> "%REL%\.private\care_ai_mode_current.txt" echo hosted
> "%REL%\.private\care_ai_chain_current.txt" echo %KOI2_PROVIDER_CHAIN%
> "%REL%\.private\care_ai_base_current.txt" echo %AI_URL%
endlocal
exit /b 0

:dryrun
echo.
echo DRY RUN: nothing deployed, no audit run. Plan:
echo   [1-4] rules audit + emulator rules test + evidence (24 h) + config check
echo   [5]   public build env from %KOI_ENV_FILE% (names only)
echo   [6]   koi-web     %WEB_URL%   KOI_AI_BASE=%AI_URL%
echo   [7]   koi-ai      %AI_URL%   KOI2_PROVIDER=chain  KOI2_PROVIDER_CHAIN=%KOI2_PROVIDER_CHAIN%  KOI_AI_MODAL_WORKER=1
echo   [8]   koi-emotion %EMO_URL%
echo DRY RUN OK
endlocal
exit /b 0

:fail
echo.
echo GO-LIVE STOPPED at the step above. Nothing after it ran. Fix it and re-run (a new run folder is used).
endlocal
exit /b 1
