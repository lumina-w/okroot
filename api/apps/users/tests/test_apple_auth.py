import hashlib
import time
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.users.models import SocialAccount, User
from apps.users.services import (
    APPLE_ISSUER,
    AppleAuthenticationError,
    AppleAuthenticationUnavailable,
    authenticate_apple_user,
)

BUNDLE_ID = "co.okroot.app"
RAW_NONCE = "raw-nonce-value"
HASHED_NONCE = hashlib.sha256(RAW_NONCE.encode()).hexdigest()

_PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def make_token(key=_PRIVATE_KEY, **overrides):
    now = int(time.time())
    claims = {
        "iss": APPLE_ISSUER,
        "aud": BUNDLE_ID,
        "sub": "apple-sub-123",
        "iat": now,
        "exp": now + 600,
        "email": "apple-user@example.com",
        "email_verified": "true",
        "nonce": HASHED_NONCE,
    }
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="RS256")


def signing_key_patch():
    return patch(
        "apps.users.services._apple_jwks_client.get_signing_key_from_jwt",
        return_value=SimpleNamespace(key=_PRIVATE_KEY.public_key()),
    )


@override_settings(APPLE_CLIENT_IDS=[BUNDLE_ID])
class AppleAuthenticationServiceTest(TestCase):
    def test_creates_verified_user_and_links_subject(self):
        with signing_key_patch():
            user = authenticate_apple_user(
                identity_token=make_token(), nonce=RAW_NONCE, name="Ana Apple"
            )

        self.assertEqual(user.email, "apple-user@example.com")
        self.assertEqual(user.name, "Ana Apple")
        self.assertTrue(user.is_email_verified)
        self.assertFalse(user.has_usable_password())
        self.assertTrue(
            SocialAccount.objects.filter(
                user=user, provider="apple", subject="apple-sub-123"
            ).exists()
        )

    def test_returning_user_matched_by_subject_without_email(self):
        existing = User.objects.create_user(
            email="relay@privaterelay.appleid.com", name="Relay", password=None
        )
        SocialAccount.objects.create(
            user=existing, provider="apple", subject="apple-sub-123"
        )

        with signing_key_patch():
            user = authenticate_apple_user(
                identity_token=make_token(email=None, email_verified=None),
                nonce=RAW_NONCE,
            )

        self.assertEqual(user.pk, existing.pk)

    def test_links_existing_email_account_case_insensitively(self):
        existing = User.objects.create_user(
            email="Apple-User@example.com", name="Existing", password="pass12345"
        )

        with signing_key_patch():
            user = authenticate_apple_user(
                identity_token=make_token(email_verified=True), nonce=RAW_NONCE
            )

        self.assertEqual(user.pk, existing.pk)
        self.assertTrue(user.has_usable_password())
        self.assertEqual(SocialAccount.objects.filter(user=existing).count(), 1)

    def test_accepts_raw_nonce_echoed_by_sdk(self):
        with signing_key_patch():
            user = authenticate_apple_user(
                identity_token=make_token(nonce=RAW_NONCE), nonce=RAW_NONCE
            )
        self.assertEqual(user.email, "apple-user@example.com")

    def test_rejects_nonce_mismatch(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(identity_token=make_token(), nonce="other")

    def test_rejects_token_without_nonce(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(nonce=None), nonce=RAW_NONCE
            )

    def test_rejects_wrong_audience(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(aud="com.attacker.app"), nonce=RAW_NONCE
            )

    def test_rejects_wrong_issuer(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(iss="https://evil.example.com"),
                nonce=RAW_NONCE,
            )

    def test_rejects_expired_token(self):
        past = int(time.time()) - 3600
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(iat=past - 600, exp=past), nonce=RAW_NONCE
            )

    def test_rejects_token_signed_by_another_key(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(key=_OTHER_KEY), nonce=RAW_NONCE
            )

    def test_rejects_unverified_email_on_first_sign_in(self):
        with signing_key_patch(), self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(
                identity_token=make_token(email_verified="false"), nonce=RAW_NONCE
            )
        self.assertFalse(User.objects.exists())

    def test_reports_key_fetch_failure_as_unavailable(self):
        with (
            patch(
                "apps.users.services._apple_jwks_client.get_signing_key_from_jwt",
                side_effect=jwt.PyJWKClientConnectionError("down"),
            ),
            self.assertRaises(AppleAuthenticationUnavailable),
        ):
            authenticate_apple_user(identity_token=make_token(), nonce=RAW_NONCE)

    def test_rejects_malformed_token(self):
        with self.assertRaises(AppleAuthenticationError):
            authenticate_apple_user(identity_token="not-a-jwt", nonce=RAW_NONCE)

    @override_settings(APPLE_CLIENT_IDS=[])
    def test_requires_apple_client_ids(self):
        with self.assertRaises(AppleAuthenticationUnavailable):
            authenticate_apple_user(identity_token=make_token(), nonce=RAW_NONCE)


@override_settings(APPLE_CLIENT_IDS=[BUNDLE_ID])
class AppleAuthViewTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("auth-apple")

    def test_returns_tokens_for_valid_identity_token(self):
        with signing_key_patch():
            response = self.client.post(
                self.url,
                {"identity_token": make_token(), "nonce": RAW_NONCE},
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["email"], "apple-user@example.com")

    def test_missing_fields_returns_400(self):
        response = self.client.post(self.url, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["error"], "Invalid request")

    def test_invalid_token_returns_401(self):
        with signing_key_patch():
            response = self.client.post(
                self.url,
                {"identity_token": make_token(), "nonce": "wrong"},
                format="json",
            )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["error"], "Apple authentication failed")

    @override_settings(APPLE_CLIENT_IDS=[])
    def test_unconfigured_returns_503(self):
        response = self.client.post(
            self.url,
            {"identity_token": make_token(), "nonce": RAW_NONCE},
            format="json",
        )
        self.assertEqual(response.status_code, 503)


class WellKnownViewTest(TestCase):
    @override_settings(APPLE_TEAM_ID="", ANDROID_SHA256_CERT_FINGERPRINTS=[])
    def test_unconfigured_files_return_404(self):
        self.assertEqual(
            self.client.get("/.well-known/apple-app-site-association").status_code,
            404,
        )
        self.assertEqual(
            self.client.get("/.well-known/assetlinks.json").status_code, 404
        )

    @override_settings(APPLE_TEAM_ID="TEAM123456", NATIVE_APP_ID=BUNDLE_ID)
    def test_apple_app_site_association(self):
        response = self.client.get("/.well-known/apple-app-site-association")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/json")
        details = response.json()["applinks"]["details"][0]
        self.assertEqual(details["appIDs"], ["TEAM123456.co.okroot.app"])
        self.assertIn({"/": "/api/*", "exclude": True}, details["components"])

    @override_settings(
        ANDROID_SHA256_CERT_FINGERPRINTS=["AA:BB"], NATIVE_APP_ID=BUNDLE_ID
    )
    def test_android_asset_links(self):
        response = self.client.get("/.well-known/assetlinks.json")

        self.assertEqual(response.status_code, 200)
        target = response.json()[0]["target"]
        self.assertEqual(target["package_name"], BUNDLE_ID)
        self.assertEqual(target["sha256_cert_fingerprints"], ["AA:BB"])

    @override_settings(APPLE_TEAM_ID="TEAM123456")
    def test_rejects_non_get(self):
        response = self.client.post("/.well-known/apple-app-site-association")
        self.assertEqual(response.status_code, 405)
