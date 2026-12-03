"""Offline tests for emotion_core with stub models: no model downloads, no Modal, no network.
    python -B -m pytest -p no:cacheprovider -q test_emotion_core.py
"""
import logging
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emotion_core import ALLOWED_COMBOS, AnalyzeError, Analyzer, Limits, create_api  # noqa: E402

SECRET_TEXT = "my private sentence about grief"
SECRET_SPEECH = "spoken words that must never be logged"


class StubModels:
    def __init__(self, faces=True, transcript=SECRET_SPEECH):
        self.faces, self.transcript_text, self.calls = faces, transcript, []

    def text_emotions(self, text):
        self.calls.append(("text_emotions", text))
        return [("sadness", 0.7), ("grief", 0.2), ("neutral", 0.05), ("joy", 0.03), ("fear", 0.01), ("anger", 0.01)]

    def sentiment(self, text):
        self.calls.append(("sentiment", text))
        return [("negative", 0.8), ("neutral", 0.15), ("positive", 0.05)]

    def speech_emotion(self, wav):
        self.calls.append(("speech_emotion", len(wav)))
        return [("neu", 0.1), ("sad", 0.6), ("ang", 0.1), ("hap", 0.2)]

    def transcribe(self, wav):
        self.calls.append(("transcribe", len(wav)))
        return self.transcript_text, "en"

    def detect_faces(self, frame):
        if not self.faces:
            return []
        return [(0, 0, 2, 2, 0.9), (0, 0, 5, 5, 0.95)]          # the larger one must be chosen

    def face_emotions(self, crops):
        self.calls.append(("face_emotions", [c for c in crops]))
        return [[("Happiness", 0.6), ("Neutral", 0.4)] for _ in crops]


class StubMedia:
    def __init__(self, seconds=3.0, frames=4, video_seconds=5.0):
        self.seconds, self.frames, self.video_seconds, self.paths = seconds, frames, video_seconds, []

    def decode_audio(self, path):
        assert os.path.exists(path)
        self.paths.append(path)
        return [0.0] * int(self.seconds * 16000), self.seconds

    def sample_frames(self, path, workdir, n, max_seconds):
        assert os.path.exists(path) and os.path.isdir(workdir)
        self.paths.append(path)
        open(os.path.join(workdir, "f_0001.png"), "wb").close()      # a decoded frame on disk, must be cleaned up
        return [f"frame{i}" for i in range(min(self.frames, n))], self.video_seconds

    def crop(self, frame, box):
        return (frame, tuple(box[:4]))


@pytest.fixture
def mk(tmp_path):
    def _mk(models=None, media=None, limits=None):
        return Analyzer(models or StubModels(), media or StubMedia(), limits or Limits(), tmp_root=str(tmp_path))
    return _mk


AUDIO, VIDEO = b"RIFFfakeaudio", b"fakevideo-bytes"


# ---------------------------------------------------------------- combinations
@pytest.mark.parametrize("kw,keys", [
    (dict(text="hello there"), {"text"}),
    (dict(audio=AUDIO), {"audio"}),
    (dict(text="hello there", video=VIDEO), {"text", "video"}),
    (dict(audio=AUDIO, video=VIDEO), {"audio", "video"}),
])
def test_allowed_combinations_return_only_sent_modalities(mk, kw, keys):
    out = mk().analyze(kw.get("text"), kw.get("audio"), kw.get("video"))
    assert set(out["modalities"]) == keys
    assert "fusion" not in str(out).lower() and "overall" not in out and "combined" not in out


@pytest.mark.parametrize("kw", [dict(), dict(video=VIDEO), dict(text="hi", audio=AUDIO),
                                dict(text="hi", audio=AUDIO, video=VIDEO), dict(text="   ")])
def test_disallowed_combinations_are_422(mk, kw):
    with pytest.raises(AnalyzeError) as e:
        mk().analyze(kw.get("text"), kw.get("audio"), kw.get("video"))
    assert e.value.status == 422 and e.value.code == "unsupported_combination"


def test_allowed_combo_table_is_exactly_the_four():
    assert sorted("+".join(sorted(c)) for c in ALLOWED_COMBOS) == ["audio", "audio+video", "text", "text+video"]


# ---------------------------------------------------------------- per-modality content
def test_text_block_has_go_emotions_top_k_and_sentiment(mk):
    t = mk(limits=Limits(top_k=3)).analyze("I miss her", None, None)["modalities"]["text"]
    assert t["emotions"]["top"] == "sadness" and len(t["emotions"]["scores"]) == 3
    assert t["emotions"]["model_language"] == "en"
    assert t["sentiment"]["top"] == "negative"


def test_audio_runs_voice_tone_then_text_models_on_transcript(mk):
    models = StubModels()
    a = mk(models=models).analyze(None, AUDIO, None)["modalities"]["audio"]
    assert a["voice_tone"]["top"] == "sad"
    assert a["transcript"]["status"] == "ok" and a["transcript"]["language"] == "en"
    assert a["transcript"]["emotions"]["top"] == "sadness" and a["transcript"]["sentiment"]["top"] == "negative"
    assert ("text_emotions", SECRET_SPEECH) in models.calls          # text models ran on the transcript


def test_audio_without_speech_reports_no_speech_not_neutral(mk):
    a = mk(models=StubModels(transcript="  ")).analyze(None, AUDIO, None)["modalities"]["audio"]
    assert a["transcript"] == {"status": "no_speech"}
    assert a["voice_tone"]["top"] == "sad"


def test_video_with_faces_aggregates_largest_face_per_frame(mk):
    models = StubModels()
    v = mk(models=models).analyze("hello", None, VIDEO)["modalities"]["video"]
    assert v["status"] == "ok" and v["frames_sampled"] == 4 and v["frames_with_face"] == 4
    assert v["emotions"]["top"] == "Happiness"
    crops = next(c for name, c in models.calls if name == "face_emotions")
    assert all(box == (0, 0, 5, 5) for _, box in crops)


def test_no_face_is_not_neutral(mk):
    v = mk(models=StubModels(faces=False)).analyze("hello", None, VIDEO)["modalities"]["video"]
    assert v["status"] == "no_face" and v["emotions"] is None and v["frames_with_face"] == 0
    assert "neutral" not in str(v).lower()


# ---------------------------------------------------------------- limits
def test_size_and_duration_limits(mk):
    small = Limits(max_text_chars=5, max_audio_bytes=4, max_video_bytes=4)
    for args, code in (((("x" * 6), None, None), "text_too_long"), ((None, AUDIO, None), "audio_too_large"),
                       (("hi", None, VIDEO), "video_too_large")):
        with pytest.raises(AnalyzeError) as e:
            mk(limits=small).analyze(*args)
        assert (e.value.status, e.value.code) == (413, code)
    with pytest.raises(AnalyzeError) as e:
        mk(media=StubMedia(seconds=61)).analyze(None, AUDIO, None)
    assert e.value.code == "audio_too_long"
    with pytest.raises(AnalyzeError) as e:
        mk(media=StubMedia(seconds=0.2)).analyze(None, AUDIO, None)
    assert e.value.code == "audio_too_short"
    with pytest.raises(AnalyzeError) as e:
        mk(media=StubMedia(video_seconds=90)).analyze("hi", None, VIDEO)
    assert e.value.code == "video_too_long"
    with pytest.raises(AnalyzeError) as e:
        mk(media=StubMedia(frames=0)).analyze("hi", None, VIDEO)
    assert e.value.code == "video_unreadable"


# ---------------------------------------------------------------- privacy
def test_media_deleted_after_success_and_failure(mk, tmp_path):
    media = StubMedia()
    mk(media=media).analyze(None, AUDIO, VIDEO)
    assert media.paths and not any(os.path.exists(p) for p in media.paths)
    assert os.listdir(tmp_path) == []

    failing = StubMedia(seconds=61)
    with pytest.raises(AnalyzeError):
        mk(media=failing).analyze(None, AUDIO, VIDEO)
    assert failing.paths and not any(os.path.exists(p) for p in failing.paths)
    assert os.listdir(tmp_path) == []


def test_content_never_logged(mk, caplog, capsys):
    caplog.set_level(logging.DEBUG)
    mk().analyze(SECRET_TEXT, None, VIDEO)
    mk().analyze(None, AUDIO, None)
    logged = caplog.text + "".join(capsys.readouterr())
    assert SECRET_TEXT not in logged and SECRET_SPEECH not in logged


# ---------------------------------------------------------------- HTTP layer
def _client(tmp_path, analyzer=None, boom=False):
    pytest.importorskip("fastapi")
    pytest.importorskip("multipart")              # python-multipart: FastAPI form parsing
    from fastapi.testclient import TestClient
    a = analyzer or Analyzer(StubModels(), StubMedia(), tmp_root=str(tmp_path))
    if boom:
        def explode(*_, **__):
            raise RuntimeError(SECRET_TEXT)
        a.analyze = explode

    def verify(h):
        if h != "Bearer good":
            raise AnalyzeError(401, "invalid_token")
        return "uid1"
    return TestClient(create_api(lambda: a, verify, lambda: {"device": "stub"}))


def test_http_health_needs_no_auth(tmp_path):
    r = _client(tmp_path).get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_http_requires_valid_token(tmp_path):
    c = _client(tmp_path)
    assert c.post("/api/v1/analyze", data={"text": "hi"}).status_code == 401
    assert c.post("/api/v1/analyze", data={"text": "hi"}, headers={"Authorization": "Bearer bad"}).status_code == 401


def test_http_multipart_combos(tmp_path):
    c, H = _client(tmp_path), {"Authorization": "Bearer good"}
    r = c.post("/api/v1/analyze", data={"text": "hello"}, headers=H)
    assert r.status_code == 200 and set(r.json()["modalities"]) == {"text"}
    r = c.post("/api/v1/analyze", files={"audio": ("a.webm", AUDIO, "audio/webm"),
                                         "video": ("v.webm", VIDEO, "video/webm")}, headers=H)
    assert r.status_code == 200 and set(r.json()["modalities"]) == {"audio", "video"}
    r = c.post("/api/v1/analyze", files={"video": ("v.webm", VIDEO, "video/webm")}, headers=H)
    assert r.status_code == 422 and r.json()["error"]["code"] == "unsupported_combination"


def test_http_upload_size_limit(tmp_path):
    a = Analyzer(StubModels(), StubMedia(), Limits(max_audio_bytes=4), tmp_root=str(tmp_path))
    r = _client(tmp_path, a).post("/api/v1/analyze", files={"audio": ("a.wav", AUDIO, "audio/wav")},
                                  headers={"Authorization": "Bearer good"})
    assert r.status_code == 413 and r.json()["error"]["code"] == "audio_too_large"


def test_http_internal_error_does_not_echo_content(tmp_path, caplog):
    caplog.set_level(logging.DEBUG)
    r = _client(tmp_path, boom=True).post("/api/v1/analyze", data={"text": SECRET_TEXT},
                                          headers={"Authorization": "Bearer good"})
    assert r.status_code == 500 and SECRET_TEXT not in r.text and SECRET_TEXT not in caplog.text


# ---------------------------------------------------------------- batch 5: client transcript, whole-clip frames
def test_client_transcript_skips_whisper_and_runs_text_models(mk):
    models = StubModels()
    a = mk(models=models).analyze(None, AUDIO, None, transcript="  I feel so tired today  ")["modalities"]["audio"]
    assert not any(c[0] == "transcribe" for c in models.calls)
    assert a["transcript"]["source"] == "client" and a["transcript"]["text"] == "I feel so tired today"
    assert a["voice_tone"]["top"] and a["transcript"]["emotions"]["top"]


def test_without_transcript_whisper_still_runs(mk):
    models = StubModels()
    a = mk(models=models).analyze(None, AUDIO, None)["modalities"]["audio"]
    assert any(c[0] == "transcribe" for c in models.calls) and a["transcript"]["source"] == "asr"


@pytest.mark.parametrize("kw,code", [(dict(text="hi"), "transcript_without_audio"),
                                     (dict(audio=AUDIO, transcript="x" * 5001), "transcript_too_long")])
def test_transcript_rules(mk, kw, code):
    with pytest.raises(AnalyzeError) as e:
        mk().analyze(kw.get("text"), kw.get("audio"), None, transcript=kw.get("transcript", "words"))
    assert e.value.code == code


def test_video_asks_for_up_to_60_frames_across_the_clip(mk):
    media = StubMedia()
    media.frames = 75
    v = mk(media=media).analyze(None, AUDIO, VIDEO, transcript="hello")["modalities"]["video"]
    assert Limits().video_frames == 60 and v["frames_sampled"] == 60


def test_http_accepts_transcript_field(tmp_path):
    from fastapi.testclient import TestClient
    models = StubModels()
    analyzer = Analyzer(models, StubMedia(), Limits(), tmp_root=str(tmp_path))
    api = create_api(lambda: analyzer, lambda h: "uid", lambda: {})
    r = TestClient(api).post("/api/v1/analyze", data={"transcript": "hello there"}, files={"audio": ("a.webm", AUDIO)})
    assert r.status_code == 200 and r.json()["modalities"]["audio"]["transcript"]["source"] == "client"
    assert not any(c[0] == "transcribe" for c in models.calls)


def test_one_av_recording_feeds_voice_and_face(mk):
    media = StubMedia()
    out = mk(media=media).analyze(None, None, None, transcript="hello there", av=b"webm-with-both-tracks")
    assert set(out["modalities"]) == {"audio", "video"}
    assert len(set(media.paths)) == 1                        # written once, read by both analyses


def test_av_cannot_be_mixed_with_audio(mk):
    with pytest.raises(AnalyzeError) as e:
        mk().analyze(None, AUDIO, None, av=b"x")
    assert e.value.code == "unsupported_combination"


def test_http_av_upload(tmp_path):
    from fastapi.testclient import TestClient
    analyzer = Analyzer(StubModels(), StubMedia(), Limits(), tmp_root=str(tmp_path))
    r = TestClient(create_api(lambda: analyzer, lambda h: "uid", lambda: {})).post(
        "/api/v1/analyze", data={"transcript": "hi there"}, files={"av": ("turn.webm", b"both-tracks")})
    assert r.status_code == 200 and set(r.json()["modalities"]) == {"audio", "video"}
