"""KOI emotion endpoint on Modal: app "koi-emotion", POST /api/v1/analyze and GET /health.

Separate app; does not touch chat_app.py, crisis_app.py or speech_app.py. Contract and privacy rules: emotion_core.py.

Deploy (from this folder; uses the same Firebase secret as koi-crisis):
    KOI_FIREBASE_SECRET=<your firebase secret name> modal deploy emotion_app.py
Scale-to-zero is the default (min_containers=0: the first request after idle pays a cold start).
Local testing without Firebase (NEVER for the demo):
    KOI_AUTH_DISABLED=1 modal serve emotion_app.py

Models (licences: README.md in this folder):
  text      SamLowe/roberta-base-go_emotions            (28 GoEmotions labels, English)
  sentiment cardiffnlp/twitter-xlm-roberta-base-sentiment (negative / neutral / positive, multilingual)
  voice     speechbrain/emotion-recognition-wav2vec2-IEMOCAP (neu / ang / hap / sad)
  ASR       faster-whisper "small" (Systran/faster-whisper-small), then the text models on the transcript
  face det  OpenCV YuNet (face_detection_yunet_2023mar.onnx, opencv_zoo, MIT) via cv2.FaceDetectorYN
  face emo  EmotiEffLib enet_b0_8_best_vgaf, ONNX engine (8 labels)
"""
import os
import modal

APP_NAME = "koi-emotion"
FIREBASE_SECRET = os.environ.get("KOI_FIREBASE_SECRET", "firebase-service-account")
AUTH_DISABLED = os.environ.get("KOI_AUTH_DISABLED", "0") == "1"
MIN_CONTAINERS = int(os.environ.get("KOI_MIN_CONTAINERS", "0"))

TEXT_MODEL = "SamLowe/roberta-base-go_emotions"
SENT_MODEL = "cardiffnlp/twitter-xlm-roberta-base-sentiment"
# Revisions are NOT pinned: HF heads seen 2026-12-03 were go_emotions d750483476..., cardiff f2f1202b1b... (prefixes).
SER_MODEL = "speechbrain/emotion-recognition-wav2vec2-IEMOCAP"
ASR_MODEL = "small"
YUNET_URL = ("https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/"
             "face_detection_yunet_2023mar.onnx")
YUNET_PATH = "/models/yunet/face_detection_yunet_2023mar.onnx"
FACE_EMO_MODEL = "enet_b0_8_best_vgaf"


def _download_models():
    """Runs at image build time so containers never download at request time."""
    import os, urllib.request
    from transformers import pipeline
    from speechbrain.inference.interfaces import foreign_class
    from faster_whisper import WhisperModel
    from emotiefflib.facial_analysis import EmotiEffLibRecognizer
    pipeline("text-classification", model=TEXT_MODEL, top_k=None)
    pipeline("text-classification", model=SENT_MODEL, top_k=None)
    foreign_class(source=SER_MODEL, pymodule_file="custom_interface.py",
                  classname="CustomEncoderWav2vec2Classifier", savedir="/models/ser")
    WhisperModel(ASR_MODEL, device="cpu", compute_type="int8", download_root="/models/whisper")
    os.makedirs(os.path.dirname(YUNET_PATH), exist_ok=True)
    urllib.request.urlretrieve(YUNET_URL, YUNET_PATH)
    EmotiEffLibRecognizer(engine="onnx", model_name=FACE_EMO_MODEL, device="cpu")


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libgl1", "libglib2.0-0")
    .pip_install("torch==2.5.1", "torchaudio==2.5.1", "numpy==1.26.4", "transformers==4.46.3",
                 "huggingface_hub==0.26.5", "sentencepiece==0.2.0", "protobuf==5.28.3", "speechbrain==1.0.3",
                 "faster-whisper==1.1.1", "opencv-python==4.10.0.84", "onnxruntime==1.20.1", "emotiefflib==1.1.1",
                 "fastapi==0.115.6", "python-multipart==0.0.20", "firebase-admin==6.6.0")
    .env({"HF_HOME": "/models/hf", "TORCH_HOME": "/models/torch"})
    .run_function(_download_models)
    .add_local_python_source("emotion_core")
)

CORS_ORIGINS = os.environ.get("KOI_CORS_ORIGINS", "").strip()
if modal.is_local() and not AUTH_DISABLED:
    # release/exhibit: the browser calls this API directly from the web app, so name its origin explicitly.
    _bad = [o for o in CORS_ORIGINS.split(",") if o.strip() and not o.strip().startswith("https://")]
    if not CORS_ORIGINS or "*" in CORS_ORIGINS or _bad:
        raise SystemExit("set KOI_CORS_ORIGINS=https://<workspace>--koi-web.modal.run (no '*') before modal deploy")
secrets = [modal.Secret.from_dict({"KOI_AUTH_DISABLED": "1" if AUTH_DISABLED else "0",
                                   "KOI_CORS_ORIGINS": CORS_ORIGINS or "*"})]
if not AUTH_DISABLED:
    assert FIREBASE_SECRET, "set KOI_FIREBASE_SECRET to the Modal secret that crisis_app.py uses (modal secret list)"
    secrets.append(modal.Secret.from_name(FIREBASE_SECRET))

app = modal.App(APP_NAME)


# ---------------------------------------------------------------- real adapters (built inside the container)
class RealModels:
    def __init__(self, device: str):
        import torch
        from transformers import pipeline
        from speechbrain.inference.interfaces import foreign_class
        from faster_whisper import WhisperModel
        import cv2
        from emotiefflib.facial_analysis import EmotiEffLibRecognizer
        self.torch, self.cv2 = torch, cv2
        dev = 0 if device == "cuda" else -1
        self._text = pipeline("text-classification", model=TEXT_MODEL, top_k=None, device=dev)
        self._sent = pipeline("text-classification", model=SENT_MODEL, top_k=None, device=dev)
        self._ser = foreign_class(source=SER_MODEL, pymodule_file="custom_interface.py",
                                  classname="CustomEncoderWav2vec2Classifier", savedir="/models/ser",
                                  run_opts={"device": device})
        self._asr = WhisperModel(ASR_MODEL, device=device, compute_type="float16" if device == "cuda" else "int8",
                                 download_root="/models/whisper")
        self._yunet = cv2.FaceDetectorYN.create(YUNET_PATH, "", (320, 320), 0.8, 0.3, 50)
        self._fer = EmotiEffLibRecognizer(engine="onnx", model_name=FACE_EMO_MODEL, device="cpu")

    def text_emotions(self, text):
        return [(d["label"], d["score"]) for d in self._text(text, truncation=True, max_length=512)[0]]

    def sentiment(self, text):
        return [(d["label"], d["score"]) for d in self._sent(text, truncation=True, max_length=512)[0]]

    def speech_emotion(self, wav16k):
        import numpy as np
        wavs = self.torch.from_numpy(np.asarray(wav16k, dtype="float32")).unsqueeze(0)
        out_prob, _, _, _ = self._ser.classify_batch(wavs)
        p = out_prob[0].detach().float().cpu().numpy()
        if (p <= 0).all():                       # the IEMOCAP interface returns log-probabilities
            p = np.exp(p)
        p = p / p.sum()
        labels = self._ser.hparams.label_encoder.decode_ndim(list(range(len(p))))
        return list(zip(labels, p.tolist()))

    def transcribe(self, wav16k):
        segments, info = self._asr.transcribe(wav16k, beam_size=1, vad_filter=True)
        return " ".join(s.text.strip() for s in segments), getattr(info, "language", None)

    def detect_faces(self, frame_rgb):
        h, w = frame_rgb.shape[:2]
        self._yunet.setInputSize((w, h))
        _, faces = self._yunet.detect(self.cv2.cvtColor(frame_rgb, self.cv2.COLOR_RGB2BGR))
        if faces is None:
            return []
        return [(int(f[0]), int(f[1]), int(f[2]), int(f[3]), float(f[14])) for f in faces]

    def face_emotions(self, crops):
        labels, scores = self._fer.predict_emotions(crops, logits=False)
        names = [self._fer.idx_to_emotion_class[i] for i in range(scores.shape[1])]
        return [list(zip(names, row.tolist())) for row in scores]


class FfmpegMedia:
    def decode_audio(self, path):
        import subprocess, numpy as np
        p = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-t", "61", "-ac", "1", "-ar", "16000",
                            "-f", "f32le", "-"], capture_output=True, timeout=60)
        if p.returncode != 0:
            from emotion_core import AnalyzeError
            raise AnalyzeError(422, "audio_unreadable", "audio could not be decoded")
        wav = np.frombuffer(p.stdout, dtype="float32")
        return wav, len(wav) / 16000.0

    def _duration(self, path):
        import subprocess
        p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                           capture_output=True, text=True, timeout=30)
        try:
            return float(p.stdout.strip())
        except ValueError:
            return 0.0

    def sample_frames(self, path, workdir, n, max_seconds):
        import glob, subprocess, cv2
        seconds = self._duration(path)
        if seconds > max_seconds:
            return [], seconds
        # ~1 frame per second across the whole clip, at most n (60) frames (batch 5; was 8 uniform frames).
        fps = min(1.0, n / seconds) if seconds > 0 else 1.0
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-t", str(max_seconds),
                        "-vf", f"fps={fps:.4f},scale='min(960,iw)':-2", "-frames:v", str(n + 1),
                        os.path.join(workdir, "f_%04d.png")], capture_output=True, timeout=90)
        files = sorted(glob.glob(os.path.join(workdir, "f_*.png")))
        if len(files) > n:
            files = [files[round(i * (len(files) - 1) / (n - 1))] for i in range(n)] if n > 1 else files[:1]
        frames = [cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2RGB) for f in files]
        return [f for f in frames if f is not None], seconds or len(files) / fps

    def crop(self, frame, box):
        x, y, w, h = (max(0, int(v)) for v in box[:4])
        return frame[y:y + h, x:x + w]


# ---------------------------------------------------------------- Modal class
@app.cls(image=image, gpu="T4", cpu=2, memory=6144, secrets=secrets, min_containers=MIN_CONTAINERS,
         max_containers=2, scaledown_window=300, timeout=180)
@modal.concurrent(max_inputs=4)
class Emotion:
    @modal.enter()
    def load(self):
        import logging, threading, time, torch
        from emotion_core import Analyzer
        logging.basicConfig(level=logging.INFO)
        t0 = time.time()
        self.lock = threading.Lock()
        self.dev = "cuda" if torch.cuda.is_available() else "cpu"
        self.auth_disabled = os.environ.get("KOI_AUTH_DISABLED", "0") == "1"
        if not self.auth_disabled:
            self._init_firebase()
        self._models = RealModels(self.dev)
        self.analyzer = Analyzer(self._models, FfmpegMedia(), model_versions={
            "text": TEXT_MODEL, "sentiment": SENT_MODEL, "voice": SER_MODEL, "asr": f"faster-whisper-{ASR_MODEL}",
            "face_detector": "opencv-yunet-2023mar", "face_emotion": f"emotiefflib-{FACE_EMO_MODEL}"})
        self.load_s = round(time.time() - t0, 1)
        print(f"loaded in {self.load_s}s dev={self.dev} auth_disabled={self.auth_disabled}")
        self.warmup = self._warm_up(self._models)

    def _warm_up(self, models):
        """One synthetic inference per model before the container takes requests, so the first real analysis does
        not pay the first-CUDA-call / ONNX session cost. Inputs are generated here (silence, a grey frame, a fixed
        sentence); nothing is stored. A warm-up failure is logged and reported on /health, never fatal."""
        import time
        import numpy as np
        m = models
        out, t0 = {}, time.time()
        steps = {
            "text": lambda: m.text_emotions("I feel okay today."),
            "sentiment": lambda: m.sentiment("I feel okay today."),
            "voice": lambda: m.speech_emotion((np.random.default_rng(0).standard_normal(16000) * 1e-3).astype("float32")),
            "asr": lambda: m.transcribe(np.zeros(16000, dtype="float32")),
            "face_detector": lambda: m.detect_faces(np.full((240, 320, 3), 128, dtype="uint8")),
            "face_emotion": lambda: m.face_emotions([np.full((112, 112, 3), 128, dtype="uint8")]),
        }
        for name, fn in steps.items():
            t = time.time()
            try:
                fn()
                out[name] = round(time.time() - t, 2)
            except Exception as exc:              # report, never crash the container over a warm-up
                out[name] = f"failed:{type(exc).__name__}"
        out["total_seconds"] = round(time.time() - t0, 1)
        print(f"warm-up {out}")
        return out

    # same pattern as crisis_app.py
    def _init_firebase(self):
        import json, firebase_admin
        from firebase_admin import credentials
        if firebase_admin._apps:
            return
        sa = None
        for _, v in os.environ.items():
            if v.strip().startswith("{"):
                try:
                    j = json.loads(v)
                    if j.get("type") == "service_account":
                        sa = j; break
                except Exception:
                    pass
        if sa:
            firebase_admin.initialize_app(credentials.Certificate(sa))
        else:
            pid = os.environ.get("FIREBASE_PROJECT_ID") or os.environ.get("GOOGLE_CLOUD_PROJECT")
            assert pid, "firebase secret has neither a service-account JSON nor FIREBASE_PROJECT_ID"
            firebase_admin.initialize_app(options={"projectId": pid})

    def _verify(self, authorization):
        from emotion_core import AnalyzeError
        if self.auth_disabled:
            return "auth-disabled"
        if not authorization or not authorization.lower().startswith("bearer "):
            raise AnalyzeError(401, "missing_bearer_token")
        from firebase_admin import auth
        try:
            return auth.verify_id_token(authorization.split(" ", 1)[1].strip())["uid"]
        except Exception:
            raise AnalyzeError(401, "invalid_token")

    @modal.asgi_app(label="koi-emotion")           # -> https://<workspace>--koi-emotion.modal.run
    def web(self):
        from emotion_core import create_api

        class _Locked:                     # one inference at a time per container (GPU models are not thread-safe)
            def __init__(s, inner): s.inner = inner
            def __getattr__(s, k): return getattr(s.inner, k)
            def analyze(s, *a, **kw):
                with self.lock:
                    return s.inner.analyze(*a, **kw)

        origins = [o.strip() for o in os.environ.get("KOI_CORS_ORIGINS", "*").split(",") if o.strip()]
        return create_api(lambda: _Locked(self.analyzer), self._verify,
                          lambda: {"device": self.dev, "auth_disabled": self.auth_disabled, "load_seconds": self.load_s,
                                   "warmup": self.warmup, "models": self.analyzer.model_versions},
                          cors_origins=origins)
