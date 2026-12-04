@echo off
rem Flip the hosted care-AI provider order on Modal koi-ai and redeploy koi-ai ONCE (final batch).
rem     E:\Koi\release\use_chain.bat gemini,groq     (default: Gemini key 1, Gemini key 2, then Groq)
rem     E:\Koi\release\use_chain.bat groq,gemini
rem Reuses release-ai\tools\modal_worker.bat on (same deploy + smoke); the Modal evaluation worker stays ON.
rem The choice is recorded in .private\care_ai_chain_current.txt and go_live.bat keeps it on later runs.
rem No keys are read or printed: koi-ai reads them from the Modal secret koi-care-llm.
setlocal EnableExtensions
set "REL=E:\Koi\release"
set "CHAIN=%~1"
set "CHAIN_OK="
for %%C in ("gemini,groq" "groq,gemini") do if /i "%CHAIN%"==%%C set "CHAIN_OK=1"
if not defined CHAIN_OK (echo usage: use_chain.bat gemini,groq^|groq,gemini & exit /b 2)
set "KOI2_PROVIDER_CHAIN=%CHAIN%"
echo Redeploying koi-ai with KOI2_PROVIDER_CHAIN=%CHAIN% (worker ON)...
call "E:\Koi\release-ai\tools\modal_worker.bat" on || (echo use_chain: koi-ai redeploy FAILED; the previous order stays live. & exit /b 3)
if not exist "%REL%\.private" mkdir "%REL%\.private"
> "%REL%\.private\care_ai_chain_current.txt" echo %CHAIN%
echo Hosted care AI order is now %CHAIN% (recorded in .private\care_ai_chain_current.txt).
endlocal
