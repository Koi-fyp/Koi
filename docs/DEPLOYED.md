# What is deployed (Modal workspace `ahsulem`)

**Update this file on every deploy** (Ahmad is the only deployer). One row per Modal app; keep the previous commit in the rollback column.

Last update: 2026-12-05 (batch 15, koi-web only). Times are UTC (PKT = UTC+5).

| app | repo | branch | commit | deployed (UTC) | URL | rollback |
|---|---|---|---|---|---|---|
| koi-web | Koi-fyp/Koi | release/exhibit | 313f729 (B15 live analytics + two live fixes; go_live web-only run_20261205_204101; tag live-2026-12-05-web-b15-2. Earlier B15 deploys today: 60f71f4 run_20261205_201109 tag live-2026-12-05-web-b15, f1e8d5a run_20261205_202951) | 2026-12-05 15:41 UTC (20:41 PKT) | https://ahsulem--koi-web.us-east.modal.run | fast: `modal app rollback koi-web` (previous version). Code: previous good 17913f4 (tag `live-2026-12-05-web-b14`): `git revert -m 1 313f729 f1e8d5a 60f71f4` on release/exhibit, push, pull in E:\Koielease, rerun `E:\Koieports14\deployun_web_b14.cmd` |
| koi-ai (care AI) | Koi-fyp/KOI-Psycholov | release/exhibit | a473dc5 (code unchanged since batch 10; chain gemini,groq, Modal worker ON) | 2026-12-04 19:45 (same go_live) | https://ahsulem--koi-ai.us-east.modal.run | same code was live before; to change the order use `E:\Koi\release\use_chain.bat groq,gemini`; worker off: `E:\Koi\release-ai\tools\modal_worker.bat off` |
| koi-emotion | Koi-fyp/Koi | feat/emotion-analyze | 2eaa239 (unchanged since batch 10) | 2026-12-04 19:45 (same go_live) | https://ahsulem--koi-emotion.us-east.modal.run | same code was live before; nothing to roll back |
| koi-chat-api | Koi-fyp/Koi | feat/chat-user-affect | ee1662f (scripted replies on any turn, plain-chat token gate) | 2026-12-04 19:39 | https://ahsulem--koi-chat-api-chatserver-web.us-east.modal.run | in E:\Koi\chat-affect: `git checkout d9c849b`, run `E:\Koi\reports\chat_fix\deploy_chat_scripted_fix.bat`, then `git checkout feat/chat-user-affect` |
| koi-crisis | Koi-fyp/Koi | (chat engine repo, `deploy/modal/crisis_app.py`) | unchanged; deployed 16-18 Oct 2026, exact commit not recorded | 16-18 Oct 2026 | (called by koi-chat-api only) | not redeployed; crisis logic is FROZEN |
| koi-speech | Koi-fyp/Koi | - | unchanged | 16-18 Oct 2026 | https://ahsulem--koi-speech-speech-web.us-east.modal.run | not redeployed |

Not deployed: the crisis-triage layer (branch `crisis-triage-flagoff`, OFF, backup only, never merged), staging app `koi-chat-triage-stage` (never deployed).

## Rules evidence (koi-web)
koi-web refuses care/platform requests when its Firestore-rules evidence is older than 24 h.
- Verified: 2026-12-05T15:41:01Z (B15 go_live run_20261205_204101; time taken from the run id, as in B14). **Expires: 2026-12-06T15:41:01Z (Sun 6 Dec 20:41 PKT).** Re-run go_live on Sunday evening before then so Monday is covered.
- B14 and B15 deployed koi-web only (web-only copy of go_live steps 0-6: `E:\Koi\reports\b14\deploy\go_live_web_b14.bat`); koi-ai and koi-emotion rows above are unchanged since batch 11.
- Renew / redeploy: from a fresh `cmd` window on Ahmad's machine:
  ```
  set COLUMNS=250
  set KOI_ENV_FILE=E:\Koi\web-integrate\repos\koi-backend\nextjs_app\.env.local
  set KOI_MODAL_WORKSPACE=ahsulem
  set KOI_AI_MODAL_WORKER=& set KOI2_PROVIDER=& set AGENTROUTER_MODEL=
  E:\Koi\release\go_live.bat
  ```
  This redeploys koi-web, koi-ai and koi-emotion and refreshes the evidence for another 24 h.

## Tags
`live-2026-12-05-web`, `live-2026-12-05-chat`, `live-2026-12-05-emotion` (Koi-fyp/Koi) and `live-2026-12-05-ai` (Koi-fyp/KOI-Psycholov) mark what is live. Rollback points from before batch 10: `pre-final-b10-release`, `pre-final-b10-chat`, `pre-final-b10-emotion`, `pre-final-b10-ai`.
