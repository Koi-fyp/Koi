@echo off
rem ===========================================================================================================
rem Deploy ONLY the Firestore composite indexes to koi-companion-fyp. Never rules, never --force.
rem Source: repos\koi-backend\nextjs_app\dev\web5-reference\firestore.indexes.json (12 composite indexes; they cover
rem every multi-field query of the web platform and the koi-ai worker, see E:\Koi\reports\batch2b.md).
rem Run from cmd after "firebase login":   E:\Koi\release\deploy_indexes.bat
rem The CLI may list indexes that exist in the project but not in the file and ask whether to delete them:
rem answer N (No). Without --force it never deletes on its own. Index builds take a few minutes; check
rem Firebase console > Firestore > Indexes until all show "Enabled". Safe to re-run.
rem ===========================================================================================================
setlocal EnableExtensions
set "REL=E:\Koi\release"
set "SRC=%REL%\repos\koi-backend\nextjs_app\dev\web5-reference\firestore.indexes.json"
where firebase >nul 2>&1 || (echo firebase CLI not found & exit /b 1)
where node >nul 2>&1 || (echo node not found & exit /b 1)
if not exist "%SRC%" (echo Missing %SRC% & exit /b 1)
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%T"
set "DIR=%REL%\.private\indexes_%STAMP%"
mkdir "%DIR%" || exit /b 1
copy /y "%SRC%" "%DIR%\firestore.indexes.json" >nul || exit /b 1
rem firebase.json with an indexes entry and NO rules entry, so this config cannot deploy rules.
node -e "require('fs').writeFileSync(process.argv[1], JSON.stringify({firestore:{indexes:'firestore.indexes.json'}}, null, 2))" "%DIR%\firebase.json" || exit /b 1
node -e "const d=require(process.argv[1]);if(!Array.isArray(d.indexes)||!d.indexes.length)process.exit(1);console.log('composite indexes to deploy: '+d.indexes.length)" "%DIR%\firestore.indexes.json" || (echo index file is not valid & exit /b 1)
pushd "%DIR%"
call firebase deploy --only firestore:indexes --project koi-companion-fyp --config firebase.json
set "RC=%ERRORLEVEL%"
popd
if not "%RC%"=="0" (echo INDEX DEPLOY FAILED ^(exit %RC%^). Nothing else was changed. & exit /b 1)
echo INDEX DEPLOY SUBMITTED. Wait for all indexes to show Enabled in the Firebase console.
exit /b 0
