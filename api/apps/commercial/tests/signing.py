"""Signed Lúmina OS requests for the internal API tests.

The Ed25519 key is generated per test run, so no key material lives in the repo.
"""

import time
import uuid
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from django.test import override_settings
from rest_framework.test import APIClient

AUDIENCE = "okroot:dev"
ISSUER = "lumina-os:dev"
KID = "os-test-1"
COMMERCIAL_SCOPES = (
    "commercial.meta:read commercial.accounts:read commercial.events:read "
    "commercial.activity:read"
)
CATALOG_SCOPES = "catalog:read catalog:write"

SIGNING_KEY = Ed25519PrivateKey.generate()
PUBLIC_PEM = (
    SIGNING_KEY.public_key()
    .public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    .decode()
)


def internal_settings(**extra: Any) -> override_settings:
    return override_settings(
        INTERNAL_COMMERCIAL_API_ENABLED=True,
        INTERNAL_CATALOG_API_ENABLED=True,
        INTERNAL_COMMERCIAL_PUBLIC_KEYS={KID: PUBLIC_PEM},
        INTERNAL_COMMERCIAL_AUDIENCE=AUDIENCE,
        INTERNAL_COMMERCIAL_ISSUER=ISSUER,
        INTERNAL_COMMERCIAL_EDGE="private-network",
        **extra,
    )


# The gitleaks marker below: `key` is a type annotation, not a secret.
def make_token(
    *,
    key: Ed25519PrivateKey | None = None,  # gitleaks:allow
    kid: str = KID,
    **claims: Any,
) -> str:
    now = int(time.time())
    body = {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "scope": f"{COMMERCIAL_SCOPES} {CATALOG_SCOPES}",
        "iat": now,
        "exp": now + 60,
        "jti": str(uuid.uuid4()),
    }
    body.update(claims)
    return jwt.encode(body, key or SIGNING_KEY, algorithm="EdDSA", headers={"kid": kid})


def signed_client(token: str | None = None, *, hop: bool = True) -> APIClient:
    """A client with a fresh assertion: a token is single use (jti replay check)."""
    client = APIClient()
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token or make_token()}"}
    if hop:
        headers["HTTP_X_OKROOT_INTERNAL_HOP"] = "1"
    client.credentials(**headers)
    return client
