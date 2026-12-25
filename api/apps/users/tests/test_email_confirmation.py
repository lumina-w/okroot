import re
from smtplib import SMTPException
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework.throttling import UserRateThrottle

from apps.users.models import User
from apps.users.tokens import email_confirmation_token_generator

REGISTER_URL = "/api/auth/register/"
CONFIRM_EMAIL_URL = "/api/auth/confirm-email/"
RESEND_URL = "/api/auth/resend-confirmation/"
PROFILE_URL = "/api/auth/profile/"
SEND_MAIL = "apps.users.services.send_mail"
MAIL_ERRORS = (SMTPException("rejected"), ConnectionRefusedError(), TimeoutError())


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

    def test_register_succeeds_when_the_email_fails(self):
        for index, error in enumerate(MAIL_ERRORS):
            with self.subTest(error=error), patch(SEND_MAIL, side_effect=error):
                response = self.client.post(
                    REGISTER_URL,
                    {
                        "email": f"nomail{index}@example.com",
                        "name": "No Mail",
                        "password": "securepass123",
                    },
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertIn("access", response.data)
                self.assertFalse(response.data["user"]["is_email_verified"])


def link_params(message):
    uid, token = re.search(r"uid=([^&\s]+)&token=(\S+)", message.body).groups()
    return {"uid": uid, "token": token}


class ResendConfirmationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = make_unverified_user()
        self.client.force_authenticate(user=self.user)

    def test_unauthenticated_returns_401(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(RESEND_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_sends_a_link_that_confirms_the_email(self):
        response = self.client.post(RESEND_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"], {"sent": True})
        self.assertEqual(mail.outbox[0].to, [self.user.email])
        self.client.post(CONFIRM_EMAIL_URL, link_params(mail.outbox[0]), format="json")
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_email_verified)

    def test_already_verified_sends_nothing(self):
        self.user.is_email_verified = True
        self.user.save()
        response = self.client.post(RESEND_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"], {"sent": False})
        self.assertEqual(mail.outbox, [])

    def test_mail_failure_returns_502(self):
        for error in MAIL_ERRORS:
            with self.subTest(error=error), patch(SEND_MAIL, side_effect=error):
                response = self.client.post(RESEND_URL)
                self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
                self.assertEqual(set(response.data), {"error", "detail"})

    @patch.dict(UserRateThrottle.THROTTLE_RATES, {"confirmation_email": "1/hour"})
    def test_past_the_rate_returns_429_with_only_detail(self):
        self.assertEqual(self.client.post(RESEND_URL).status_code, 200)
        response = self.client.post(RESEND_URL)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(set(response.data), {"detail"})
        self.assertEqual(len(mail.outbox), 1)


class EmailChangeTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = make_unverified_user("old@example.com")
        self.client.force_authenticate(user=self.user)

    def _verify(self):
        self.user.is_email_verified = True
        self.user.save()

    def _change(self, email):
        return self.client.patch(PROFILE_URL, {"email": email}, format="json")

    def test_new_email_is_unverified_and_gets_a_confirmation(self):
        self._verify()
        response = self._change("new@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["is_email_verified"])
        self.assertEqual([m.to for m in mail.outbox], [["new@example.com"]])
        self.client.post(CONFIRM_EMAIL_URL, link_params(mail.outbox[0]), format="json")
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_email_verified)

    def test_link_for_the_old_address_does_not_verify_the_new_one(self):
        self.client.post(RESEND_URL)
        old_link = link_params(mail.outbox[0])
        self._change("new@example.com")
        response = self.client.post(CONFIRM_EMAIL_URL, old_link, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_email_verified)

    def test_same_email_keeps_the_verification(self):
        self._verify()
        for email in ("old@example.com", "OLD@example.com"):
            with self.subTest(email=email):
                response = self._change(email)
                self.assertTrue(response.data["data"]["is_email_verified"])
        self.assertEqual(mail.outbox, [])

    def test_mail_failure_does_not_fail_the_update(self):
        self._verify()
        with patch(SEND_MAIL, side_effect=SMTPException("rejected")):
            response = self._change("new@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "new@example.com")
        self.assertFalse(self.user.is_email_verified)

    @patch.dict(UserRateThrottle.THROTTLE_RATES, {"confirmation_email": "1/hour"})
    def test_past_the_rate_the_change_is_saved_without_an_email(self):
        self._change("one@example.com")
        response = self._change("two@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["is_email_verified"])
        self.assertEqual([m.to for m in mail.outbox], [["one@example.com"]])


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
