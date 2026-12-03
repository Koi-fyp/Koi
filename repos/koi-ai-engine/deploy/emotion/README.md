# koi-emotion (Modal)

`POST /api/v1/analyze` (multipart: `text`, `audio`, `video`) and `GET /health`. Firebase ID token required
(`Authorization: Bearer <id token>`), verified with firebase-admin exactly as `deploy/modal/crisis_app.py` does.

## Combinations

| Sent | Result keys under `modalities` |
|---|---|
| text | `text` |
| audio | `audio` (voice tone + transcript → text models) |
| text + video | `text`, `video` |
| audio + video | `audio`, `video` |

Anything else (nothing, video alone, text+audio, all three) → `422 unsupported_combination`.

- Per-modality results only; absent modalities are omitted; **no fusion score**.
- Video with no detected face → `{"status": "no_face", "emotions": null}`. It is never reported as neutral.
- Audio with no recognised speech → `transcript: {"status": "no_speech"}`; voice tone is still reported.
- go_emotions is English-only (`model_language: "en"`); Urdu/Roman-Urdu text gets low-quality labels. Sentiment is multilingual.

## Limits and privacy

text 5,000 chars; audio 15 MB / 0.5–60 s; video 40 MB / 60 s, 8 frames sampled. Uploads go to a per-request
temp directory removed in `finally`; Starlette upload spools are closed. Logs carry only modality names, status codes,
timings and exception type names, never text, transcripts or media. `min_containers=0` (scale to zero), unless
`KOI_MIN_CONTAINERS` is set at deploy time.

## Deploy (run by a human)

```bash
cd repos/koi-ai-engine/deploy/emotion
KOI_FIREBASE_SECRET=<same secret name koi-crisis uses> modal deploy emotion_app.py
```
`KOI_CORS_ORIGINS` is required (release/exhibit): the web origin, e.g.
`https://<workspace>--koi-web.modal.run`; `*` and non-https origins are refused at deploy time. URL label:
`https://<workspace>--koi-emotion.modal.run`. `E:\Koi\release\go_live.bat` deploys this app last.

## Tests (offline, stub models)

```bash
python -B -m pytest -p no:cacheprovider -q test_emotion_core.py
```
HTTP tests need `fastapi` + `python-multipart`; otherwise they are skipped.

## Model licences (checked 2026-12-03 from HF / GitHub metadata)

| Component | Licence | Caveat |
|---|---|---|
| SamLowe/roberta-base-go_emotions | MIT (HF tag) | GoEmotions data: Apache-2.0 (Google) |
| cardiffnlp/twitter-xlm-roberta-base-sentiment | **no licence on the HF model card**; xlm-t code repo is Apache-2.0 | README says dataset/Twitter terms may restrict; treat weights as unclear |
| speechbrain/emotion-recognition-wav2vec2-IEMOCAP | Apache-2.0 (HF tag) | trained on IEMOCAP, whose licence is research-only |
| faster-whisper small (Systran/faster-whisper-small) | MIT | OpenAI Whisper weights MIT |
| OpenCV YuNet face detector (opencv_zoo) | MIT (model dir LICENSE); opencv-python MIT, opencv_zoo repo Apache-2.0 | — |
| EmotiEffLib 1.1.1 | Apache-2.0 (code) | `enet_b0_8_best_vgaf` is pre-trained on AffectNet (research/non-commercial terms) |

Fine for an academic exhibit; the three caveats need review before any commercial use.
