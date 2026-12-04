@echo off
rem ===========================================================================================================
rem record_ready.bat (batch 10, s9): run this right before recording. Read-only apart from warming the services.
rem   1 warm.bat (one /health per service; a cold GPU service can take a few minutes)
rem   2 smoke checks: deploy\smoke.cjs web / ai / emotion (same checks go_live runs after each deploy)
rem   3 rules-evidence expiry (newest .private\run_* that produced verified-rules.json)
rem   4 credit-relevant state (min containers, crisis triage flag) and the 10-minute click path
rem Prints no secret values. Does not deploy anything. To renew the rules evidence: E:\Koi\release\go_live.bat
rem ===========================================================================================================
setlocal EnableExtensions
set "REL=%~dp0"
if "%REL:~-1%"=="\" set "REL=%REL:~0,-1%"
if not defined KOI_ENV_FILE set "KOI_ENV_FILE=E:\Koi\web-integrate\repos\koi-backend\nextjs_app\.env.local"
node "%REL%\deploy\modal_urls.cjs" "%KOI_ENV_FILE%" "%TEMP%\koi_record_urls.cmd" || (echo Could not derive the service URLs & exit /b 1)
call "%TEMP%\koi_record_urls.cmd"
set "RC=0"

echo.
echo [1] warming the services
call "%REL%\warm.bat"

echo.
echo [2] smoke checks
node "%REL%\deploy\smoke.cjs" web "%WEB_URL%" || set "RC=1"
node "%REL%\deploy\smoke.cjs" ai "%AI_URL%" || set "RC=1"
node "%REL%\deploy\smoke.cjs" emotion "%EMO_URL%" "%WEB_URL%" || set "RC=1"

echo.
echo [3] rules evidence (care pages and /api/v1 fail once it expires; 24 h after go_live step 1)
node -e "const fs=require('fs'),p=require('path'),d=p.join(process.argv[1],'.private');let r=[];try{r=fs.readdirSync(d).filter(n=>n.startsWith('run_')&&fs.existsSync(p.join(d,n,'verified-rules.json'))).sort()}catch{};if(!r.length){console.log('  no rules evidence found: run go_live.bat');process.exit(0)}const f=p.join(d,r[r.length-1],'verified-rules.json'),j=JSON.parse(fs.readFileSync(f,'utf8'));const flat=(o,k='')=>Object.entries(o||{}).flatMap(([a,v])=>v&&typeof v==='object'?flat(v,k+a+'.'):[[k+a,v]]);const hits=flat(j).filter(([k])=>/expir|valid_until|not_after/i.test(k));console.log('  run '+r[r.length-1]);for(const [k,v] of hits){const t=Date.parse(v)||(typeof v==='number'?v:NaN);console.log('  '+k+' = '+v+(isNaN(t)?'':'  ('+(t>Date.now()?'valid for '+((t-Date.now())/3600000).toFixed(1)+' h':'EXPIRED: run go_live.bat')+')'))}if(!hits.length&&j.verified_at){const t=Date.parse(j.verified_at)+864e5;console.log('  verified_at '+j.verified_at+'  expires '+new Date(t).toISOString()+'  ('+(t>Date.now()?'valid for '+((t-Date.now())/3600000).toFixed(1)+' h':'EXPIRED: run go_live.bat')+')')}" "%REL%"

echo.
echo [4] credit-relevant state
echo   GPU apps deploy with min containers 0: they cost credit only while warm (about 5 min after the last request,
echo   crisis 15 min). "warm.bat loop" keeps them warm and costs credit for as long as it runs: close it after recording.
echo   Production chat: feat/chat-user-affect (no crisis-triage code; crisis behaviour unchanged).
echo   Crisis triage: OFF and NOT deployed (reports\crisis_triage_eval.md recommends option A).
echo.
echo   10-minute click path (details in reports\REHEARSAL.md; type ONLY the safe phrases listed there):
echo    0:00 Home, Chat anonymously, consent
echo    1:00 /chat: "Hi KOI, I just finished my lunch"
echo    2:00 scripted lines: "can you see me?"  "are you human?"  "is this therapy?"
echo    3:30 "I want to talk to a therapist" (referral card), "I want to make friends at university" (ladder card)
echo    5:00 Mode: Video + Audio, one voice message, emotion chip
echo    6:30 avatar page (/companion-scene): one safe line
echo    7:30 care: psychologist and patient views, notifications, questionnaire + AI evaluation
echo    9:30 settings / privacy, close
echo.
if "%RC%"=="0" (echo READY: smoke checks passed) else (echo NOT READY: a smoke check failed, see above)
endlocal & exit /b %RC%
