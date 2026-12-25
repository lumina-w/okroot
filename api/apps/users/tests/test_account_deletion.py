from datetime import timedelta
from unittest.mock import MagicMock, patch

import jwt
import requests
import stripe
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.payments.models import Subscription
from apps.payments.services import cancel_stripe_renewal
from apps.users import crypto
from apps.users.models import SocialAccount, User
from apps.users.services import (
    APPLE_REVOKE_URL,
    APPLE_TOKEN_URL,
    AccountDeletionError,
    _apple_client_secret,
    _store_apple_refresh_token,
    cancel_account_deletion,
    purge_deleted_accounts,
    request_account_deletion,
    revoke_apple_tokens,
)

PASSWORD = "S3gura!pass-2026"

_EC_KEY = ec.generate_private_key(ec.SECP256R1())
_EC_PEM = _EC_KEY.private_bytes(
    serialization.Encoding.PEM,
    serialization.PrivateFormat.PKCS8,
    serialization.NoEncryption(),
).decode()

APPLE_KEYS = {
    "APPLE_CLIENT_IDS": ["co.okroot.app"],
    "APPLE_TEAM_ID": "TEAM123456",
    "APPLE_KEY_ID": "KEY1234567",
    "APPLE_PRIVATE_KEY": _EC_PEM,
}


def make_user(email="ana@example.com", password=PASSWORD):
    return User.objects.create_user(email=email, name="Ana", password=password)


def ok_response(payload=None):
    response = MagicMock()
    response.raise_for_status.return_value = None
    response.json.return_value = payload or {}
    return response


class CryptoTest(TestCase):
    def test_round_trip(self):
        token = crypto.encrypt("refresh-abc")
        self.assertNotIn("refresh-abc", token)
        self.assertEqual(crypto.decrypt(token), "refresh-abc")

    def test_empty_and_tampered_values(self):
        self.assertEqual(crypto.encrypt(""), "")
        self.assertEqual(crypto.decrypt(""), "")
        self.assertEqual(crypto.decrypt("not-a-token"), "")


class SetPasswordViewTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("auth-set-password")

    def test_social_user_sets_first_password(self):
        user = make_user(password=None)
        self.client.force_authenticate(user)
        self.assertFalse(
            self.client.get(reverse("auth-me")).data["data"]["has_password"]
        )

        response = self.client.post(self.url, {"password": PASSWORD}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["data"]["has_password"])
        user.refresh_from_db()
        self.assertTrue(user.check_password(PASSWORD))

    def test_existing_password_returns_409(self):
        user = make_user()
        self.client.force_authenticate(user)
        response = self.client.post(
            self.url, {"password": "Otra!clave-2026"}, format="json"
        )
        self.assertEqual(response.status_code, 409)
        user.refresh_from_db()
        self.assertTrue(user.check_password(PASSWORD))

    def test_weak_password_returns_400(self):
        self.client.force_authenticate(make_user(password=None))
        response = self.client.post(self.url, {"password": "12345678"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_unauthenticated_returns_401(self):
        response = self.client.post(self.url, {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 401)


class RequestAccountDeletionTest(TestCase):
    def setUp(self):
        self.user = make_user()

    def test_wrong_password_is_rejected(self):
        with self.assertRaises(AccountDeletionError):
            request_account_deletion(user=self.user, password="wrong")
        self.user.refresh_from_db()
        self.assertIsNone(self.user.deletion_requested_at)

    def test_user_without_password_is_rejected(self):
        user = make_user(email="social@example.com", password=None)
        with self.assertRaises(AccountDeletionError):
            request_account_deletion(user=user, password="")

    def test_schedules_deletion_and_blacklists_refresh_tokens(self):
        refresh = RefreshToken.for_user(self.user)

        scheduled_for = request_account_deletion(user=self.user, password=PASSWORD)

        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.deletion_requested_at)
        self.assertEqual(
            scheduled_for, self.user.deletion_requested_at + timedelta(days=30)
        )
        response = APIClient().post(
            reverse("auth-refresh"), {"refresh": str(refresh)}, format="json"
        )
        self.assertEqual(response.status_code, 401)

    @patch("apps.payments.services._stripe")
    def test_cancels_stripe_renewal(self, mock_stripe):
        Subscription.objects.update_or_create(
            user=self.user,
            defaults={
                "plan": Subscription.PLAN_PRO,
                "payment_method": Subscription.PAYMENT_STRIPE,
                "external_subscription_id": "sub_123",
            },
        )

        request_account_deletion(user=self.user, password=PASSWORD)

        mock_stripe.return_value.Subscription.modify.assert_called_once_with(
            "sub_123", cancel_at_period_end=True
        )
        subscription = Subscription.objects.get(user=self.user)
        self.assertTrue(subscription.cancel_at_period_end)
        self.assertTrue(subscription.is_pro)

        cancel_account_deletion(self.user)

        subscription.refresh_from_db()
        self.assertTrue(subscription.cancel_at_period_end)
        mock_stripe.return_value.Subscription.modify.assert_called_once()

    @patch("apps.payments.services._stripe")
    def test_subscription_already_ended_in_stripe_does_not_block(self, mock_stripe):
        mock_stripe.return_value.Subscription.modify.side_effect = (
            stripe.InvalidRequestError("canceled", None)
        )
        mock_stripe.return_value.Subscription.retrieve.return_value = {
            "id": "sub_123",
            "status": "canceled",
        }
        Subscription.objects.update_or_create(
            user=self.user,
            defaults={
                "plan": Subscription.PLAN_FREE,
                "status": Subscription.STATUS_EXPIRED,
                "payment_method": Subscription.PAYMENT_STRIPE,
                "external_subscription_id": "sub_123",
            },
        )

        request_account_deletion(user=self.user, password=PASSWORD)

        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.deletion_requested_at)
        self.assertEqual(
            Subscription.objects.get(user=self.user).status,
            Subscription.STATUS_CANCELLED,
        )

    @patch("apps.payments.services._stripe")
    def test_stripe_failure_keeps_account_untouched(self, mock_stripe):
        mock_stripe.return_value.Subscription.modify.side_effect = (
            stripe.APIConnectionError("down")
        )
        Subscription.objects.update_or_create(
            user=self.user,
            defaults={
                "plan": Subscription.PLAN_PRO,
                "payment_method": Subscription.PAYMENT_STRIPE,
                "external_subscription_id": "sub_123",
            },
        )

        response = self._delete_via_api(PASSWORD)

        self.assertEqual(response.status_code, 503)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.deletion_requested_at)

    def _delete_via_api(self, password):
        client = APIClient()
        client.force_authenticate(self.user)
        return client.post(
            reverse("auth-delete-account"), {"password": password}, format="json"
        )


class CancelStripeRenewalTest(TestCase):
    @patch("apps.payments.services._stripe")
    def test_skips_non_stripe_and_free_users(self, mock_stripe):
        user = make_user()
        Subscription.objects.update_or_create(
            user=user,
            defaults={
                "plan": Subscription.PLAN_PRO,
                "payment_method": None,
                "external_subscription_id": "123",
            },
        )
        self.assertFalse(cancel_stripe_renewal(user))
        self.assertFalse(cancel_stripe_renewal(make_user(email="b@example.com")))
        mock_stripe.assert_not_called()


class DeleteAccountViewTest(TestCase):
    def setUp(self):
        self.user = make_user()
        self.url = reverse("auth-delete-account")

    def _client_with_token(self):
        client = APIClient()
        token = RefreshToken.for_user(self.user).access_token
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return client

    def test_returns_202_and_rejects_the_old_access_token(self):
        client = self._client_with_token()

        response = client.post(self.url, {"password": PASSWORD}, format="json")

        self.assertEqual(response.status_code, 202)
        self.assertIn("deletion_scheduled_for", response.data["data"])
        self.assertEqual(client.get(reverse("auth-me")).status_code, 401)

    def test_wrong_password_returns_403(self):
        response = self._client_with_token().post(
            self.url, {"password": "wrong"}, format="json"
        )
        self.assertEqual(response.status_code, 403)

    def test_missing_password_returns_400(self):
        response = self._client_with_token().post(self.url, {}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_unauthenticated_returns_401(self):
        response = APIClient().post(self.url, {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 401)


class ReactivationTest(TestCase):
    def test_login_cancels_pending_deletion(self):
        user = make_user()
        user.deletion_requested_at = timezone.now()
        user.save()

        response = APIClient().post(
            reverse("auth-login"),
            {"email": user.email, "password": PASSWORD},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["account_reactivated"])
        user.refresh_from_db()
        self.assertIsNone(user.deletion_requested_at)

    def test_login_without_pending_deletion(self):
        user = make_user()
        response = APIClient().post(
            reverse("auth-login"),
            {"email": user.email, "password": PASSWORD},
            format="json",
        )
        self.assertFalse(response.data["account_reactivated"])
        self.assertFalse(cancel_account_deletion(user))


@override_settings(**APPLE_KEYS)
class AppleTokenTest(TestCase):
    def setUp(self):
        self.user = make_user()
        self.account = SocialAccount.objects.create(
            user=self.user, provider=SocialAccount.PROVIDER_APPLE, subject="sub-1"
        )

    def test_client_secret_is_signed_with_the_apple_key(self):
        secret = _apple_client_secret()
        header = jwt.get_unverified_header(secret)
        claims = jwt.decode(
            secret,
            _EC_KEY.public_key(),
            algorithms=["ES256"],
            audience="https://appleid.apple.com",
        )
        self.assertEqual(header["kid"], "KEY1234567")
        self.assertEqual(claims["iss"], "TEAM123456")
        self.assertEqual(claims["sub"], "co.okroot.app")

    @override_settings(APPLE_PRIVATE_KEY="")
    def test_client_secret_empty_without_key(self):
        self.assertEqual(_apple_client_secret(), "")

    @patch("apps.users.services.requests.post")
    def test_exchange_stores_encrypted_refresh_token(self, mock_post):
        mock_post.return_value = ok_response({"refresh_token": "apple-refresh"})

        _store_apple_refresh_token(self.account, "auth-code")

        self.assertEqual(mock_post.call_args.args[0], APPLE_TOKEN_URL)
        self.account.refresh_from_db()
        self.assertNotIn("apple-refresh", self.account.refresh_token_encrypted)
        self.assertEqual(
            crypto.decrypt(self.account.refresh_token_encrypted), "apple-refresh"
        )

    @patch("apps.users.services.requests.post")
    def test_exchange_failure_does_not_raise(self, mock_post):
        mock_post.side_effect = requests.ConnectionError("down")
        _store_apple_refresh_token(self.account, "auth-code")
        self.account.refresh_from_db()
        self.assertEqual(self.account.refresh_token_encrypted, "")

    @patch("apps.users.services.requests.post")
    def test_revoke_sends_decrypted_token(self, mock_post):
        mock_post.return_value = ok_response()
        self.account.refresh_token_encrypted = crypto.encrypt("apple-refresh")
        self.account.save()

        self.assertEqual(revoke_apple_tokens(self.user), 1)

        self.assertEqual(mock_post.call_args.args[0], APPLE_REVOKE_URL)
        self.assertEqual(mock_post.call_args.kwargs["data"]["token"], "apple-refresh")

    @patch("apps.users.services.requests.post")
    def test_revoke_without_stored_token_is_skipped(self, mock_post):
        self.assertEqual(revoke_apple_tokens(self.user), 0)
        mock_post.assert_not_called()


class PurgeDeletedAccountsTest(TestCase):
    def test_deletes_only_accounts_past_the_grace_period(self):
        now = timezone.now()
        due = make_user(email="due@example.com")
        due.deletion_requested_at = now - timedelta(days=31)
        due.save()
        recent = make_user(email="recent@example.com")
        recent.deletion_requested_at = now - timedelta(days=5)
        recent.save()
        active = make_user(email="active@example.com")

        with patch("apps.users.services.revoke_apple_tokens") as mock_revoke:
            count = purge_deleted_accounts(now=now)

        self.assertEqual(count, 1)
        mock_revoke.assert_called_once()
        self.assertFalse(User.objects.filter(pk=due.pk).exists())
        self.assertTrue(User.objects.filter(pk=recent.pk).exists())
        self.assertTrue(User.objects.filter(pk=active.pk).exists())
        self.assertFalse(Subscription.objects.filter(user_id=due.pk).exists())

    def test_command_runs(self):
        call_command("purge_deleted_accounts", stdout=MagicMock())
