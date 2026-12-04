"""Modal/vLLM wiring for the KOI chat service."""
import json
import os
import sys
from pathlib import Path

import modal

from chat_core import build_app
from crisis_client import ModalCrisisClient

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
VOLUME_MOUNT = "/vol"
MODEL_PATH = "/vol/model"
BASE_MODEL_REPO = "Qwen/Qwen3-4B-Instruct-2507"
VLLM_VERSION = "vllm==0.13.0"
MAX_MODEL_LEN = 8192
MAX_REPLY_TOKENS = 512

# Batch 10 (5.6): staging deploys set KOI_CHAT_APP_NAME=koi-chat-triage-stage; production keeps koi-chat-api.
app = modal.App(os.environ.get("KOI_CHAT_APP_NAME") or "koi-chat-api")
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(VLLM_VERSION, "transformers", "torch", "fastapi", "firebase-admin")
    .add_local_python_source("chat_core", "stream_extract", "crisis_client", "reply_api", "capability_intercept",
                              "crisis_triage")
    .add_local_file(str(Path(__file__).with_name("capability_replies.json")), "/root/capability_replies.json")
    .add_local_file(str(Path(__file__).with_name("intercept_veto_terms.json")), "/root/intercept_veto_terms.json")
    .add_local_dir(str(REPO_ROOT / "koi_policy"), remote_path="/root/koi_policy")
    .add_local_dir(str(Path(__file__).with_name("triage")), remote_path="/root/triage")
)
volume = modal.Volume.from_name("koi-merged-model")
firebase_secret = modal.Secret.from_name("firebase-service-account")
director_secret = modal.Secret.from_name("koi-director")


def reply_backend(env=os.environ):
    """Deploy-time flag: "api" only when KOI_REPLY_BACKEND=api in the deploying shell; anything else is "local"."""
    return "api" if env.get("KOI_REPLY_BACKEND") == "api" else "local"


def llm_secrets(env=os.environ):
    """The hosted-LLM secret is referenced ONLY for an api deploy, so a missing secret cannot break the default deploy."""
    return [modal.Secret.from_name("koi-llm-api")] if reply_backend(env) == "api" else []


def triage_enabled(env=os.environ):
    """Batch 10 (5.4): crisis triage is OFF unless the deploying shell sets KOI_CRISIS_TRIAGE=1."""
    return env.get("KOI_CRISIS_TRIAGE", "0") == "1"


def triage_secrets(env=os.environ):
    """The Groq secret koi-triage is referenced ONLY when triage is on, so a flag-off deploy is unchanged."""
    return [modal.Secret.from_name("koi-triage")] if triage_enabled(env) else []


def triage_env(env=os.environ):
    """Flag-off deploy passes KOI_CRISIS_TRIAGE=0 only. Test hooks pass through ONLY with KOI_TRIAGE_TEST_MODE=1."""
    out = {"KOI_CRISIS_TRIAGE": "1" if triage_enabled(env) else "0"}
    if triage_enabled(env):
        out.update({k: env.get(k, "") for k in ("KOI_TRIAGE_MODEL", "KOI_TRIAGE_TIMEOUT_S")})
        if env.get("KOI_TRIAGE_TEST_MODE") == "1":
            out.update({k: env.get(k, "") for k in ("KOI_TRIAGE_TEST_MODE", "KOI_TRIAGE_TEST_DELAY_MS",
                                                      "KOI_TRIAGE_TEST_FORCE_ERROR")})
    return out


@app.cls(
    image=image, gpu="T4", volumes={VOLUME_MOUNT: volume},
    secrets=[firebase_secret, director_secret, *llm_secrets(), *triage_secrets()],
    env={
        "VLLM_ATTENTION_BACKEND": "TRITON_ATTN",
        "KOI_EXERCISES": os.environ.get("KOI_EXERCISES", "0"),
        "KOI_CORS_ORIGINS": os.environ.get("KOI_CORS_ORIGINS", "*"),
        "KOI_DEBUG_TRACE": os.environ.get("KOI_DEBUG_TRACE", "0"),
        "KOI_REPLY_BACKEND": reply_backend(),
        # Optional override of the voice-turn transcript wait; empty means chat_core's default.
        "KOI_AUDIO_WAIT_S": os.environ.get("KOI_AUDIO_WAIT_S", ""),
        # Batch 10: capability rules block (default on) and scripted capability replies (default all ids/langs).
        "KOI_CAPABILITY_RULES": os.environ.get("KOI_CAPABILITY_RULES", "1"),
        "KOI_SCRIPTED_IDS": os.environ.get("KOI_SCRIPTED_IDS", ""),
        "KOI_SCRIPTED_LANGS": os.environ.get("KOI_SCRIPTED_LANGS", ""),
        **triage_env(),
    },
    scaledown_window=300, min_containers=int(os.environ.get("KOI_MIN_CONTAINERS", "0")),
    timeout=600,
)
@modal.concurrent(max_inputs=8)
class ChatServer:
    @modal.enter()
    def load(self):
        import firebase_admin
        from firebase_admin import auth as fb_auth, credentials
        from transformers import AutoTokenizer
        from vllm import AsyncEngineArgs, AsyncLLMEngine, SamplingParams
        from vllm.sampling_params import StructuredOutputsParams

        firebase_admin.initialize_app(credentials.Certificate(json.loads(os.environ["SERVICE_ACCOUNT_JSON"])))
        self.fb_auth = fb_auth
        self.tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL_REPO)
        self.engine = AsyncLLMEngine.from_engine_args(AsyncEngineArgs(
            model=MODEL_PATH, tokenizer=BASE_MODEL_REPO, max_model_len=MAX_MODEL_LEN,
            dtype="float16", gpu_memory_utilization=0.85))

        def sampling(schema=None, **kwargs):
            values = dict(max_tokens=kwargs.pop("max_tokens", MAX_REPLY_TOKENS),
                          temperature=kwargs.pop("temperature", 0.4),
                          top_p=kwargs.pop("top_p", 0.8), top_k=kwargs.pop("top_k", 20),
                          repetition_penalty=kwargs.pop("repetition_penalty", 1.15))
            if schema is not None:
                values["structured_outputs"] = StructuredOutputsParams(json=schema)
            return SamplingParams(**values)
        self.sampling = sampling

    def _verify(self, token):
        if not token:
            raise ValueError("missing token")
        return self.fb_auth.verify_id_token(token)

    @modal.asgi_app()
    def web(self):
        def verify(token):
            return self._verify(token)
        return build_app(self.engine, self.tokenizer, verify, self.sampling,
                         {"MAX_MODEL_LEN": MAX_MODEL_LEN, "MAX_REPLY_TOKENS": MAX_REPLY_TOKENS,
                          "policy_path": "/root/koi_policy",
                          "crisis_client": ModalCrisisClient()})
