"""KOI emotion analysis core: request validation, per-modality analysis and the HTTP API, with models injected.

Nothing here imports torch, transformers, speechbrain, faster-whisper, OpenCV or EmotiEffLib: the Modal app
(emotion_app.py) supplies real model adapters; the tests supply stubs. That keeps the contract testable offline.

Contract (POST /api/v1/analyze, multipart/form-data; fields text, audio, video):
  allowed combinations: text | audio | text+video | audio+video. Anything else is 422.
  - Per-modality results only. A modality that was not sent is absent from "modalities" (never null, never zero).
  - No fusion: there is no combined score or label across modalities.
  - Video with no detectable face is status "no_face" with emotions null. It is NOT neutral.
  - Audio with no recognisable speech is status "no_speech" for the transcript part; the voice-tone part still runs.
  - Optional form field `transcript` (only with audio, batch 5): the caller already has the transcript (the chat
    server's ASR), so Whisper is skipped and the text models run on it; transcript.source is "client".
  - Optional upload `av` (batch 5): ONE audio+video recording (e.g. webm with both tracks). It counts as audio+video,
    is written once and read by both the voice and the face analysis; it cannot be combined with audio or video.
  - Video: face frames are sampled across the WHOLE clip at about 1 frame per second, at most 60 frames.
Privacy: uploads are written to a private temporary directory that is removed after every request (success or
failure). Content (text, transcript, media) is never logged; logs carry only sizes, counts, timings and error codes.
"""
import logging
import os
import shutil
import tempfile
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Optional, Protocol, Sequence

log = logging.getLogger("koi.emotion")

API_VERSION = "emotion-0.1"
ALLOWED_COMBOS = (frozenset({"text"}), frozenset({"audio"}), frozenset({"text", "video"}),
                  frozenset({"audio", "video"}))
ALLOWED_COMBOS_TEXT = "text, audio, text+video, audio+video"


@dataclass(frozen=True)
class Limits:
    max_text_chars: int = 5000
    max_audio_bytes: int = 15 * 1024 * 1024
    max_video_bytes: int = 40 * 1024 * 1024
    max_audio_seconds: float = 60.0
    max_video_seconds: float = 60.0
    min_audio_seconds: float = 0.5
    video_frames: int = 60                # max frames; sampled ~1/s across the whole clip (batch 5; was 8)
    top_k: int = 5                        # top go_emotions labels returned (all 28 are scored)


class AnalyzeError(Exception):
    """A request failure reported as HTTP status + machine-readable code (never contains user content)."""

    def __init__(self, status: int, code: str, message: str = ""):
        super().__init__(code)
        self.status, self.code, self.message = status, code, message or code


Scores = Sequence[tuple[str, float]]


class Models(Protocol):
    """What the analyzer needs. Real adapters live in emotion_app.py; tests pass stubs."""

    def text_emotions(self, text: str) -> Scores: ...            # go_emotions, 28 labels
    def sentiment(self, text: str) -> Scores: ...                # negative / neutral / positive
    def speech_emotion(self, wav16k) -> Scores: ...              # IEMOCAP: neu / ang / hap / sad
    def transcribe(self, wav16k) -> tuple[str, Optional[str]]: ...   # (text, language code or None)
    def detect_faces(self, frame) -> list[tuple[int, int, int, int, float]]: ...   # x, y, w, h, confidence
    def face_emotions(self, crops: list) -> list[Scores]: ...     # one score list per face crop


class Media(Protocol):
    """Decoding backend. Paths are inside the per-request temporary directory."""

    def decode_audio(self, path: str) -> tuple[Any, float]: ...  # (mono float32 16 kHz samples, seconds)
    def sample_frames(self, path: str, workdir: str, n: int, max_seconds: float) -> tuple[list, float]: ...
    # -> (RGB frames as HxWx3 uint8 arrays, clip seconds)
    def crop(self, frame, box) -> Any: ...


# ---------------------------------------------------------------- helpers
def _norm(scores: Scores) -> list[dict]:
    out = sorted(((str(l), float(s)) for l, s in scores), key=lambda x: -x[1])
    return [{"label": l, "score": round(s, 4)} for l, s in out]


def _top(scores: Scores, k: int) -> dict:
    ranked = _norm(scores)
    return {"top": ranked[0]["label"] if ranked else None, "scores": ranked[:k]}


def _mean_scores(per_face: list[Scores]) -> list[tuple[str, float]]:
    totals: dict[str, float] = {}
    for scores in per_face:
        for label, s in scores:
            totals[label] = totals.get(label, 0.0) + float(s)
    n = max(len(per_face), 1)
    return [(l, v / n) for l, v in totals.items()]


def validate_combo(present: set[str]) -> None:
    if frozenset(present) not in ALLOWED_COMBOS:
        sent = "+".join(sorted(present)) or "nothing"
        raise AnalyzeError(422, "unsupported_combination",
                           f"sent {sent}; allowed: {ALLOWED_COMBOS_TEXT}")


# ---------------------------------------------------------------- analyzer
@dataclass
class Analyzer:
    models: Models
    media: Media
    limits: Limits = field(default_factory=Limits)
    model_versions: dict = field(default_factory=dict)
    tmp_root: Optional[str] = None        # tests point this at a pytest tmp dir

    def text_block(self, text: str) -> dict:
        return {"status": "ok",
                "emotions": {**_top(self.models.text_emotions(text), self.limits.top_k), "model_language": "en"},
                "sentiment": _top(self.models.sentiment(text), 3)}

    def audio_block(self, path: str, transcript: Optional[str] = None) -> dict:
        wav, seconds = self.media.decode_audio(path)
        if seconds > self.limits.max_audio_seconds:
            raise AnalyzeError(413, "audio_too_long", f"audio longer than {self.limits.max_audio_seconds:g} s")
        if seconds < self.limits.min_audio_seconds:
            raise AnalyzeError(422, "audio_too_short", f"audio shorter than {self.limits.min_audio_seconds:g} s")
        block: dict = {"status": "ok", "duration_s": round(seconds, 2),
                       "voice_tone": _top(self.models.speech_emotion(wav), 4)}
        source = "client" if transcript else "asr"
        if transcript:
            language = None                       # the caller's transcript: Whisper is skipped entirely
        else:
            transcript, language = self.models.transcribe(wav)
        transcript = (transcript or "").strip()
        if not transcript:
            block["transcript"] = {"status": "no_speech"}
        else:
            t = transcript[: self.limits.max_text_chars]
            block["transcript"] = {"text": t, "language": language, "source": source, **self.text_block(t)}
        return block

    def video_block(self, path: str, workdir: str) -> dict:
        frames, seconds = self.media.sample_frames(path, workdir, self.limits.video_frames,
                                                   self.limits.max_video_seconds)
        if seconds > self.limits.max_video_seconds:
            raise AnalyzeError(413, "video_too_long", f"video longer than {self.limits.max_video_seconds:g} s")
        if not frames:
            raise AnalyzeError(422, "video_unreadable", "no frames could be decoded")
        crops = []
        for frame in frames:
            faces = self.models.detect_faces(frame)
            if faces:                                   # largest face per frame (the speaker in a selfie view)
                box = max(faces, key=lambda b: b[2] * b[3])
                crops.append(self.media.crop(frame, box))
        block: dict = {"frames_sampled": len(frames), "frames_with_face": len(crops),
                       "duration_s": round(seconds, 2)}
        if not crops:
            block.update(status="no_face", emotions=None)     # explicit: absence of a face is not "neutral"
            return block
        per_face = self.models.face_emotions(crops)
        block.update(status="ok", emotions=_top(_mean_scores(per_face), 8),
                     aggregation="mean over frames with a detected face")
        return block

    def analyze(self, text: Optional[str], audio: Optional[bytes], video: Optional[bytes],
                audio_name: str = "audio", video_name: str = "video", transcript: Optional[str] = None,
                av: Optional[bytes] = None, av_name: str = "av") -> dict:
        t0 = time.time()
        if av:
            if audio or video:
                raise AnalyzeError(422, "unsupported_combination", "send av alone, or audio/video separately")
            if len(av) > self.limits.max_video_bytes:
                raise AnalyzeError(413, "video_too_large")
        text = text.strip() if isinstance(text, str) else None
        transcript = transcript.strip() if isinstance(transcript, str) and transcript.strip() else None
        if transcript and not (audio or av):
            raise AnalyzeError(422, "transcript_without_audio", "transcript is accepted only with audio")
        if transcript and len(transcript) > self.limits.max_text_chars:
            raise AnalyzeError(413, "transcript_too_long")
        present = {k for k, v in (("text", text), ("audio", audio or av), ("video", video or av)) if v}
        validate_combo(present)
        if text and len(text) > self.limits.max_text_chars:
            raise AnalyzeError(413, "text_too_long", f"text longer than {self.limits.max_text_chars} characters")
        if audio and len(audio) > self.limits.max_audio_bytes:
            raise AnalyzeError(413, "audio_too_large")
        if video and len(video) > self.limits.max_video_bytes:
            raise AnalyzeError(413, "video_too_large")

        modalities: dict = {}
        workdir = tempfile.mkdtemp(prefix="koi-emo-", dir=self.tmp_root)
        try:
            if text:
                modalities["text"] = self.text_block(text)
            if av:
                path = os.path.join(workdir, "in_av" + _safe_ext(av_name))
                _write(path, av)
                modalities["audio"] = self.audio_block(path, transcript)
                frames_dir = os.path.join(workdir, "frames")
                os.mkdir(frames_dir)
                modalities["video"] = self.video_block(path, frames_dir)
            if audio:
                path = os.path.join(workdir, "in_audio" + _safe_ext(audio_name))
                _write(path, audio)
                modalities["audio"] = self.audio_block(path, transcript)
            if video:
                path = os.path.join(workdir, "in_video" + _safe_ext(video_name))
                _write(path, video)
                frames_dir = os.path.join(workdir, "frames")
                os.mkdir(frames_dir)
                modalities["video"] = self.video_block(path, frames_dir)
        finally:
            shutil.rmtree(workdir, ignore_errors=True)
        ms = int((time.time() - t0) * 1000)
        log.info("analyze ok modalities=%s ms=%d", ",".join(sorted(modalities)), ms)   # no content
        return {"api_version": API_VERSION, "modalities": modalities, "model_versions": self.model_versions,
                "timing_ms": ms}


def _safe_ext(name: Optional[str]) -> str:
    ext = os.path.splitext(name or "")[1].lower()
    return ext if ext in {".wav", ".webm", ".ogg", ".mp3", ".m4a", ".mp4", ".mov", ".mkv", ".opus"} else ".bin"


def _write(path: str, data: bytes) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(data)


# ---------------------------------------------------------------- HTTP API
def create_api(get_analyzer: Callable[[], Analyzer], verify: Callable[[Optional[str]], str],
               health: Callable[[], dict], cors_origins: Sequence[str] = ()):
    """FastAPI app. verify(authorization_header) returns a uid or raises AnalyzeError(401, ...)."""
    from typing import Optional as Opt
    from fastapi import FastAPI, File, Form, Header, UploadFile
    from fastapi.responses import JSONResponse

    api = FastAPI(title="KOI emotion", version=API_VERSION)
    if cors_origins:
        from fastapi.middleware.cors import CORSMiddleware
        api.add_middleware(CORSMiddleware, allow_origins=list(cors_origins), allow_methods=["POST", "GET", "OPTIONS"],
                           allow_headers=["Authorization", "Content-Type"])

    def err(e: AnalyzeError):
        return JSONResponse(status_code=e.status, content={"error": {"code": e.code, "message": e.message}})

    def read(upload, limit: int, kind: str) -> Optional[bytes]:
        if upload is None:
            return None
        data = upload.file.read(limit + 1)
        if len(data) > limit:
            raise AnalyzeError(413, f"{kind}_too_large")
        return data or None

    @api.get("/health")
    def _health():
        return {"status": "ok", "api_version": API_VERSION, **health()}

    @api.post("/api/v1/analyze")
    def _analyze(text: Opt[str] = Form(None), transcript: Opt[str] = Form(None), audio: Opt[UploadFile] = File(None),
                 av: Opt[UploadFile] = File(None),
                 video: Opt[UploadFile] = File(None), authorization: Opt[str] = Header(None)):
        try:
            verify(authorization)
            analyzer = get_analyzer()
            a = read(audio, analyzer.limits.max_audio_bytes, "audio")
            v = read(video, analyzer.limits.max_video_bytes, "video")
            b = read(av, analyzer.limits.max_video_bytes, "video")
            return analyzer.analyze(text, a, v, audio_name=getattr(audio, "filename", "") or "",
                                    video_name=getattr(video, "filename", "") or "", transcript=transcript,
                                    av=b, av_name=getattr(av, "filename", "") or "")
        except AnalyzeError as e:
            log.info("analyze rejected code=%s status=%d", e.code, e.status)
            return err(e)
        except Exception as e:                      # never echo exception text: it may quote content
            log.error("analyze failed type=%s", type(e).__name__)
            return err(AnalyzeError(500, "internal_error"))
        finally:
            for u in (audio, video, av):
                if u is not None:
                    try:
                        u.file.close()              # Starlette spools large uploads to disk; close removes them
                    except Exception:
                        pass

    return api
