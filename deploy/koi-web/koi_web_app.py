"""koi-web on Modal (release/exhibit): the Next.js app as a production build on ONE long-running server container,
in reviewed-production mode against the live Firebase project koi-companion-fyp. Not deployed from here; run by a
human through E:\\Koi\\release\\go_live.bat, which prepares the two local inputs first:

  deploy/koi-web/public-build.json   allowlisted NEXT_PUBLIC_* values only (extract_public_env.cjs)
  KOI_RULES_EVIDENCE                 path of a fresh verified-rules.json (scripts/web5-rules-evidence.cjs, <24 h old)

    set KOI_AI_BASE=https://<workspace>--koi-ai.modal.run
    set KOI_RULES_EVIDENCE=E:\\Koi\\release\\.private\\<run>\\verified-rules.json
    modal deploy deploy/koi-web/koi_web_app.py

Secrets by name: firebase-service-account (SERVICE_ACCOUNT_JSON -> FIREBASE_ADMIN_SDK for the server process only),
koi-web (KOI_PLATFORM_CURSOR_SIGNING_KEY). The image gets the app source WITHOUT .env* files, .local/, review/,
node_modules/ or build output; the public build values are passed as environment variables, not as a file.
The rules evidence is mounted at run time (not baked into an image layer). It expires 24 h after verification and
the server re-checks it on every platform request: redeploy with fresh evidence on the exhibit day.
"""
import json
import os
import pathlib
import subprocess

import modal

APP_NAME = "koi-web"
LABEL = "koi-web"                                   # -> https://<workspace>--koi-web.modal.run
LIVE_PROJECT = "koi-companion-fyp"
HERE = pathlib.Path(__file__).resolve().parent
# Inside the container this module is /root/koi_web_app.py (no parents[1]); the local source path is only needed locally.
NEXT_DIR = HERE.parents[1] / "repos" / "koi-backend" / "nextjs_app" if modal.is_local() else pathlib.Path("/srv/app")
EVIDENCE_REMOTE = "/srv/evidence/verified-rules.json"
PORT = 3000

# Spark-plan polling for the exhibit (ms). The NEXT_PUBLIC values are inlined by `next build`, so they must be in
# public-build.json (go_live.bat passes them as overrides); deploy refuses if they are missing or different.
EXHIBIT_PUBLIC_POLL = {
    "NEXT_PUBLIC_KOI_PLATFORM_NAV_POLL_MS": "60000",
    # batch 10: an open thread polls at 4 s only while visible, focused and active in the last 2 min; else 20 s; hidden paused
    "NEXT_PUBLIC_KOI_PLATFORM_MESSAGE_POLL_MS": "4000",     # count-only head poll (~2 reads)
    "NEXT_PUBLIC_KOI_PLATFORM_UNREAD_POLL_MS": "30000",     # legacy name, no longer read by the client (batch 10)
    # batch 10: ONE leader tab per user polls the cheap count (2-3 reads) every 12 s while any tab is visible, 60 s hidden,
    # paused after 5 min idle; the list is fetched only when the count changes or on focus/action
    "NEXT_PUBLIC_KOI_PLATFORM_NOTIFICATION_POLL_MS": "12000",
}
EXHIBIT_ACCESS_POLL_MS = "60000"                    # server-side access re-check (runtime, not inlined)

PUBLIC: dict = {}
RUNTIME: dict = {}
EVIDENCE_LOCAL = ""
if modal.is_local():
    PUBLIC = json.loads((HERE / "public-build.json").read_text(encoding="utf-8"))
    bad = [k for k in PUBLIC if not k.startswith("NEXT_PUBLIC_")]
    if bad or PUBLIC.get("NEXT_PUBLIC_FIREBASE_PROJECT_ID") != LIVE_PROJECT:
        raise SystemExit("public-build.json must hold only NEXT_PUBLIC_* names for koi-companion-fyp")
    wrong = [k for k, v in EXHIBIT_PUBLIC_POLL.items() if PUBLIC.get(k) != v]
    if wrong:
        raise SystemExit("public-build.json poll values differ from the exhibit plan: " + ", ".join(wrong))
    EVIDENCE_LOCAL = os.environ.get("KOI_RULES_EVIDENCE", "")
    if not EVIDENCE_LOCAL or not os.path.isfile(EVIDENCE_LOCAL):
        raise SystemExit("set KOI_RULES_EVIDENCE to a fresh verified-rules.json")
    evidence = json.loads(pathlib.Path(EVIDENCE_LOCAL).read_text(encoding="utf-8"))
    ai_base = os.environ.get("KOI_AI_BASE", "").rstrip("/")
    if not ai_base.startswith("https://"):
        raise SystemExit("set KOI_AI_BASE=https://<workspace>--koi-ai.modal.run")
    RUNTIME = {                                     # non-secret server configuration
        "KOI_PLATFORM_MODE": "reviewed-production",
        "KOI_PLATFORM_FIREBASE_PROJECT_ID": LIVE_PROJECT,
        "KOI_PLATFORM_RULESET_SHA256": evidence["rules_sha256"],
        "KOI_PLATFORM_RULES_EVIDENCE_PATH": EVIDENCE_REMOTE,
        "KOI_AI_BASE": ai_base,
        "KOI_PLATFORM_ACCESS_POLL_MS": EXHIBIT_ACCESS_POLL_MS,
    }

_IGNORE = [".env*", "**/.env*", ".local", "node_modules", ".next", ".next-dev", "review", ".claude", "*.log",
           "**/firestore-debug.log", "test-results", "**/*.pem", "**/*service-account*.json", "**/*adminsdk*.json"]
image = (
    modal.Image.from_registry("node:22-bookworm-slim", add_python="3.11")
    .env({"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production", **PUBLIC})
    .add_local_dir(str(NEXT_DIR), "/srv/app", copy=True, ignore=_IGNORE)
    # NODE_ENV=production makes npm ci skip devDependencies; next build needs typescript (tsconfig "@/*" paths),
    # tailwindcss, postcss and autoprefixer, so install them for the build.
    .run_commands("cd /srv/app && npm ci --include=dev --no-audit --no-fund && npm run build")
)
if EVIDENCE_LOCAL:
    image = image.add_local_file(EVIDENCE_LOCAL, EVIDENCE_REMOTE)        # run-time mount, refreshed each deploy

secrets = [modal.Secret.from_dict(RUNTIME), modal.Secret.from_name("firebase-service-account"),
           modal.Secret.from_name("koi-web")]
app = modal.App(APP_NAME)


@app.function(image=image, secrets=secrets, cpu=2, memory=2048, min_containers=1, max_containers=1,
              scaledown_window=1200, timeout=24 * 3600)
@modal.concurrent(max_inputs=200)
@modal.web_server(PORT, startup_timeout=180, label=LABEL)
def serve():
    env = {k: v for k, v in os.environ.items() if k != "SERVICE_ACCOUNT_JSON"}
    for var in ("FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "GOOGLE_APPLICATION_CREDENTIALS",
                "NEXT_PUBLIC_KOI_PLATFORM_AUTH_EMULATOR_URL", "NEXT_PUBLIC_KOI_COMPANION_DEMO_EMULATOR",
                "KOI_PLATFORM_BOOTSTRAP_SERVICE_ACCOUNT", "KOI_PLATFORM_BOOTSTRAP_ADMIN_UID"):
        env.pop(var, None)
    if not os.environ.get("SERVICE_ACCOUNT_JSON") or not os.environ.get("KOI_PLATFORM_CURSOR_SIGNING_KEY"):
        raise RuntimeError("secrets firebase-service-account / koi-web are incomplete")
    env["FIREBASE_ADMIN_SDK"] = os.environ["SERVICE_ACCOUNT_JSON"]          # name the server code expects
    check = subprocess.run(["node", "-e", "require('./src/lib/platform/server/admin-config.cjs').configuration()"],
                           cwd="/srv/app", env=env, capture_output=True)
    if check.returncode != 0:                        # never print stderr: it could quote configuration
        raise RuntimeError("reviewed-production configuration refused (stale evidence, project or credential)")
    subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", str(PORT)],
                     cwd="/srv/app", env=env)
