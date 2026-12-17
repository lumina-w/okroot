from django.core import mail
from django.test import override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import User
from apps.users.tokens import email_confirmation_token_generator

REGISTER_URL = "/api/auth/register/"
CONFIRM_EMAIL_URL = "/api/auth/confirm-email/"


def make_unverified_user(email="confirm-me@test.com"):
    return User.objects.create_user(
        email=email, name="Confirm Me", password="testpass123"
    )


class RegisterSendsConfirmationTests(APITestCase):
    def test_register_creates_unverified_user(self):
        response = self.client.post(
            REGISTER_URL,
            {
                "email": "fresh@example.com",
                "name": "Fresh User",
                "password": "securepass123",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email="fresh@example.com")
        self.assertFalse(user.is_email_verified)

    def test_register_sends_confirmation_email(self):
        self.client.post(
            REGISTER_URL,
            {
                "email": "fresh@example.com",
                "name": "Fresh User",
                "password": "securepass123",
            },
        )
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("fresh@example.com", mail.outbox[0].to)

    def test_register_still_returns_tokens(self):
        response = self.client.post(
            REGISTER_URL,
            {
                "email": "fresh@example.com",
                "name": "Fresh User",
                "password": "securepass123",
            },
        )
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)


class ConfirmEmailTests(APITestCase):
    def setUp(self):
        self.user = make_unverified_user()
        self.uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        self.token = email_confirmation_token_generator.make_token(self.user)

    def test_valid_token_verifies_email(self):
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": self.token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_email_verified)

    def test_double_confirm_is_idempotent(self):
        self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": self.token},
            format="json",
        )
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": self.token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_email_verified)

    def test_already_verified_returns_200(self):
        self.user.is_email_verified = True
        self.user.save(update_fields=["is_email_verified"])
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": "any-token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    @override_settings(EMAIL_CONFIRMATION_TIMEOUT=-1)
    def test_expired_token_returns_400(self):
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": self.token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_email_verified)

    def test_invalid_token_returns_400(self):
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": "bogus-token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_email_verified)

    def test_invalid_uid_returns_400(self):
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": "###", "token": self.token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unknown_user_returns_400(self):
        ghost_uid = urlsafe_base64_encode(force_bytes(999999))
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": ghost_uid, "token": self.token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_missing_fields_returns_400(self):
        response = self.client.post(CONFIRM_EMAIL_URL, {"uid": self.uid}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_reset_token_does_not_confirm_email(self):
        """A reset token must not double as a confirmation token (distinct salt)."""
        from django.contrib.auth.tokens import default_token_generator

        reset_token = default_token_generator.make_token(self.user)
        response = self.client.post(
            CONFIRM_EMAIL_URL,
            {"uid": self.uid, "token": reset_token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
