from pathlib import Path

import environ

# Load .env before importing base so env vars are available when base runs
environ.Env.read_env(Path(__file__).resolve().parent.parent.parent / ".env")

from config.settings.base import *  # noqa: F401, F403

DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "*"]

DATABASES = {
    "default": env.db("DATABASE_URL", default=f"sqlite:///{BASE_DIR}/db.sqlite3")
}

CORS_ALLOW_ALL_ORIGINS = True

# Local auth emails must return to the local PWA. Production keeps the defaults
# from base.py unless the environment overrides them.
FRONTEND_PASSWORD_RESET_URL = env(
    "FRONTEND_PASSWORD_RESET_URL",
    default="http://app.okroot.localhost:5175/reset-password",
)
FRONTEND_EMAIL_CONFIRM_URL = env(
    "FRONTEND_EMAIL_CONFIRM_URL",
    default="http://app.okroot.localhost:5175/confirm-email",
)

# Disable axes in development/tests to avoid interference
AXES_ENABLED = False

# DRF throttling tracks request counts in the Django cache. The default
# LocMemCache lives for the whole `manage.py test` process, so anon/user
# counts leak between tests and trip 429s unrelated to the code under test.
# Throttling is a production protection — neutralize it in dev/test.
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_CLASSES": [],
    # Views that name their own throttle scope still need a rate.
    "DEFAULT_THROTTLE_RATES": {
        "internal": "10000/min",
        "public_catalog": "10000/min",
        "scan_analyze": "10000/min",
        "confirmation_email": "10000/min",
    },
}

try:
    import debug_toolbar  # noqa: F401

    INSTALLED_APPS += ["debug_toolbar"]
    MIDDLEWARE += ["debug_toolbar.middleware.DebugToolbarMiddleware"]
    INTERNAL_IPS = ["127.0.0.1"]
except ImportError:
    pass
