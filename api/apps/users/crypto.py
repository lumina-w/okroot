"""Symmetric encryption for provider tokens stored in the database.

The Fernet key is derived from SECRET_KEY with HKDF, so no extra secret is
needed. Rotating SECRET_KEY makes previously stored tokens unreadable;
``decrypt`` then returns an empty string and callers treat the token as gone.
"""

import base64

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings

_HKDF_INFO = b"okroot.users.provider-token.v1"


def _fernet():
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_HKDF_INFO).derive(
        settings.SECRET_KEY.encode()
    )
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt(value):
    if not value:
        return ""
    return _fernet().encrypt(value.encode()).decode()


def decrypt(value):
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken:
        return ""
