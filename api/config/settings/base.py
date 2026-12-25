import json
from datetime import timedelta
from pathlib import Path

import environ

env = environ.Env()

BASE_DIR = Path(__file__).resolve().parent.parent.parent

SECRET_KEY = env("SECRET_KEY", default="django-insecure-dev-key-change-in-production")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "drf_spectacular_sidecar",
    "corsheaders",
    "apps.users",
    "apps.scanner",
    "apps.diary",
    "apps.recipes",
    "apps.insights",
    "apps.market",
    "apps.sync",
    "apps.payments",
    "apps.catalog",
    "apps.commercial",
    "axes",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "config.middleware.ContentSecurityPolicyMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "axes.middleware.AxesMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

AUTH_USER_MODEL = "users.User"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": (
            "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"
        )
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
# Calendar days (diary, streak, water, weekly market) follow Colombia time. The
# monthly scan quota is cut in UTC on purpose (apps.payments.services).
TIME_ZONE = "America/Bogota"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.users.authentication.ActiveAccountJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_RENDERER_CLASSES": ("rest_framework.renderers.JSONRenderer",),
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "20/hour",
        "user": "1000/hour",
        # Per user on label scans, on top of "user": each one is a paid model call.
        "scan_analyze": "60/hour",
        # Per user on confirmation emails (apps.users.views).
        "confirmation_email": "5/hour",
        # Per Lúmina OS signing key on /internal/ (apps.commercial.views.InternalThrottle).
        "internal": "120/min",
        # Per client IP on the public catalog read at /api/v1/public/.
        "public_catalog": "300/min",
    },
}

AUTHENTICATION_BACKENDS = [
    "axes.backends.AxesStandaloneBackend",
    "django.contrib.auth.backends.ModelBackend",
]

# django-axes: lock /api/auth/login/ after 5 failures in 10 min
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = timedelta(minutes=10)
AXES_LOCKOUT_PARAMETERS = [["ip_address"]]
AXES_RESET_ON_SUCCESS = True
AXES_LOCKOUT_CALLABLE = "apps.users.utils.axes_lockout_response"

SPECTACULAR_SETTINGS = {
    "TITLE": "OKroot API",
    "DESCRIPTION": (
        "Django REST API for OKroot, a nutrition PWA for people with celiac "
        "disease, diabetes, and/or lactose intolerance."
    ),
    "VERSION": "0.1.0",
    # The reference is for Lumina W developers only: staff accounts, either
    # with a JWT or with a Django admin session (so it opens in a browser).
    # JWT goes first so an anonymous request gets 401 instead of 403.
    "SERVE_PERMISSIONS": ["rest_framework.permissions.IsAdminUser"],
    "SERVE_AUTHENTICATION": [
        "apps.users.authentication.ActiveAccountJWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "SERVE_INCLUDE_SCHEMA": False,
    "PREPROCESSING_HOOKS": ["config.api_docs.exclude_internal_endpoints"],
    # validatorUrl null keeps Swagger UI from calling validator.swagger.io.
    "SWAGGER_UI_SETTINGS": {"deepLinking": True, "validatorUrl": None},
    "SWAGGER_UI_DIST": "SIDECAR",
    "SWAGGER_UI_FAVICON_HREF": "SIDECAR",
    "REDOC_DIST": "SIDECAR",
    "ENUM_NAME_OVERRIDES": {
        "ActivityLevelEnum": "apps.users.models.User.ACTIVITY_CHOICES",
        "FitGoalEnum": "apps.users.models.User.FIT_GOAL_CHOICES",
        "GlycemicClassificationEnum": ["low", "medium", "high"],
        "SubscriptionPlanEnum": "apps.payments.models.Subscription.PLAN_CHOICES",
        "SubscriptionStatusEnum": "apps.payments.models.Subscription.STATUS_CHOICES",
        "PaymentMethodEnum": (
            "apps.payments.models.Subscription.PAYMENT_METHOD_CHOICES"
        ),
        # Two distinct "category" choice sets — disambiguate the schema enums.
        "ShoppingCategoryEnum": (
            "apps.recipes.models.ShoppingListItem.CATEGORY_CHOICES"
        ),
        "MarketCategoryEnum": "apps.market.models.BaseFood.CATEGORY_CHOICES",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=60),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

CORS_ALLOWED_ORIGINS = [o for o in env.list("CORS_ALLOWED_ORIGINS", default=[]) if o]

ANTHROPIC_API_KEY = env("ANTHROPIC_API_KEY", default="")
CLOUDINARY_URL = env("CLOUDINARY_URL", default="")
GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", default="")
# Extra Google OAuth client IDs accepted as the ID token audience: the iOS and
# Android clients used by the native (Capacitor) app. The web client above is
# always accepted when set.
GOOGLE_NATIVE_CLIENT_IDS = [
    c for c in env.list("GOOGLE_NATIVE_CLIENT_IDS", default=[]) if c
]

# Sign in with Apple: accepted ID token audiences (the iOS bundle ID, plus a
# Services ID if Apple login is ever offered on the web). Empty disables
# POST /api/auth/apple/.
APPLE_CLIENT_IDS = [c for c in env.list("APPLE_CLIENT_IDS", default=[]) if c]

# Native app links (served under /.well-known/). Each file answers 404 until
# its values are set.
NATIVE_APP_ID = env("NATIVE_APP_ID", default="co.okroot.app")
APPLE_TEAM_ID = env("APPLE_TEAM_ID", default="")
# Sign in with Apple key (.p8) used to sign the client secret for Apple's token
# and revoke endpoints. Needed to revoke Apple tokens when an account is
# deleted; without it the revoke is skipped and logged. The PEM can be given
# with literal "\\n" sequences in place of newlines.
APPLE_KEY_ID = env("APPLE_KEY_ID", default="")
APPLE_PRIVATE_KEY = env("APPLE_PRIVATE_KEY", default="").replace("\\n", "\n")

# Account deletion: days between the request and the permanent purge run by
# `manage.py purge_deleted_accounts`. Signing in again within the window
# cancels the deletion.
ACCOUNT_DELETION_GRACE_DAYS = env.int("ACCOUNT_DELETION_GRACE_DAYS", default=30)
ANDROID_SHA256_CERT_FINGERPRINTS = [
    f for f in env.list("ANDROID_SHA256_CERT_FINGERPRINTS", default=[]) if f
]

# Email — used by the password reset flow. Defaults to the console backend so
# dev never silently sends real mail; production overrides via env vars.
EMAIL_BACKEND = env(
    "EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
# Emails are sent inside the request: a mail server that hangs must fail before
# the Gunicorn worker times out.
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="OKroot <no-reply@okroot.co>")

# Frontend URL the password reset email links to. The PWA reads ?uid & ?token
# from the querystring and POSTs them to /api/auth/password-reset-confirm/.
FRONTEND_PASSWORD_RESET_URL = env(
    "FRONTEND_PASSWORD_RESET_URL",
    default="https://app.okroot.co/reset-password",
)

# Frontend URL the email-confirmation email links to. The PWA reads ?uid &
# ?token and POSTs them to /api/auth/confirm-email/.
FRONTEND_EMAIL_CONFIRM_URL = env(
    "FRONTEND_EMAIL_CONFIRM_URL",
    default="https://app.okroot.co/confirm-email",
)

# How long an email-confirmation token stays valid, in seconds. 24h default.
EMAIL_CONFIRMATION_TIMEOUT = env.int("EMAIL_CONFIRMATION_TIMEOUT", default=60 * 60 * 24)

# --- Payments (Stripe) -----------------------------------------------------
# Provider credentials. Set in the production environment; never hardcoded.
# Defaults are empty so
# the app imports without them — calls fail loudly only when actually used.
STRIPE_SECRET_KEY = env("STRIPE_SECRET_KEY", default="")
STRIPE_WEBHOOK_SECRET = env("STRIPE_WEBHOOK_SECRET", default="")

# Pro pricing. Stripe bills USD.
PRO_PRICE_USD = env("PRO_PRICE_USD", default="4.99")

# Where the hosted checkout sends the user back.
PAYMENTS_SUCCESS_URL = env(
    "PAYMENTS_SUCCESS_URL",
    default="https://app.okroot.co/payments/success",
)
PAYMENTS_CANCEL_URL = env(
    "PAYMENTS_CANCEL_URL",
    default="https://app.okroot.co/payments/error",
)

# Content-Security-Policy header value, emitted by config.middleware.
# img-src allows Cloudinary (recipe images via User.avatar / Recipe.image_url),
# data: URIs, and blob: URLs (client-side MealEntry image previews).
CONTENT_SECURITY_POLICY = env(
    "CONTENT_SECURITY_POLICY",
    default=(
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob: "
        "https://res.cloudinary.com https://*.cloudinary.com"
    ),
)

# Policy for the Swagger UI and ReDoc pages only (config.api_docs). Their
# self-hosted bundles need inline styles and ReDoc a blob: worker; nothing is
# loaded from a third-party origin.
API_DOCS_CONTENT_SECURITY_POLICY = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; "
    "font-src 'self' data:; "
    "worker-src 'self' blob:; "
    "connect-src 'self'; "
    "frame-ancestors 'none'; "
    "base-uri 'self'"
)

# The scanner accepts images up to 5 MB, sent base64 inside JSON (about 6.7 MB of
# body). Django's 2.5 MB default would reject them before the view can answer with
# its own size error; DRF 3.16+ no longer swallows RequestDataTooBig.
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024

# Internal commercial API for Lúmina OS (`/internal/commercial/v1/`, LW-STD-IPI).
# Off unless enabled. Callers sign a short JWT with a key listed in
# INTERNAL_COMMERCIAL_PUBLIC_KEYS (JSON object: key id -> PEM public key).
COMMERCIAL_REPORTING_TIMEZONE = "America/Bogota"
INTERNAL_COMMERCIAL_API_ENABLED = env.bool(
    "INTERNAL_COMMERCIAL_API_ENABLED", default=False
)
INTERNAL_COMMERCIAL_PUBLIC_KEYS = json.loads(
    env("INTERNAL_COMMERCIAL_PUBLIC_KEYS", default="{}") or "{}"
)
INTERNAL_COMMERCIAL_AUDIENCE = env("INTERNAL_COMMERCIAL_AUDIENCE", default="okroot:dev")
INTERNAL_COMMERCIAL_ISSUER = env("INTERNAL_COMMERCIAL_ISSUER", default="lumina-os:dev")
# `private-network`: only the proxy's private server sets X-OKroot-Internal-Hop
# (LW-STD-IPI ADR-013). `cloudflare-access`: verified against CF_ACCESS_AUD,
# skipped when it is empty (local only).
INTERNAL_COMMERCIAL_EDGE = env("INTERNAL_COMMERCIAL_EDGE", default="private-network")
CF_ACCESS_TEAM_DOMAIN = env("CF_ACCESS_TEAM_DOMAIN", default="")
CF_ACCESS_AUD = env("CF_ACCESS_AUD", default="")
# Keys the jti hash of the access log and the replay cache.
INTERNAL_COMMERCIAL_HASH_KEY = (
    env("INTERNAL_COMMERCIAL_HASH_KEY", default="") or SECRET_KEY
)

# Product catalog (`apps.catalog`): public read at /api/v1/public/ for the
# landing, the guide and the app, and /internal/catalog/v1/ for Lúmina OS to
# edit it, with the same service JWT and network check as the commercial API.
# The values below only fill the product record when it is first created.
APP_NAME = env("APP_NAME", default="OKroot")
SUPPORT_EMAIL = env("SUPPORT_EMAIL", default="contact@luminaw.co")
CATALOG_PRODUCT_SLUG = env(
    "CATALOG_PRODUCT_SLUG", default=INTERNAL_COMMERCIAL_AUDIENCE.split(":", 1)[0]
)
CATALOG_DOCS_URL = env("CATALOG_DOCS_URL", default="https://docs.okroot.co")
APP_URL = env("APP_URL", default="https://app.okroot.co")
INTERNAL_CATALOG_API_ENABLED = env.bool("INTERNAL_CATALOG_API_ENABLED", default=False)
# HTTPS deploy hooks of the static consumers (landing, guide), called once per
# burst of catalog writes so they rebuild with the new copy.
CATALOG_REBUILD_WEBHOOK_URLS = [
    u for u in env.list("CATALOG_REBUILD_WEBHOOK_URLS", default=[]) if u
]
CATALOG_REBUILD_DEBOUNCE_SECONDS = 15
