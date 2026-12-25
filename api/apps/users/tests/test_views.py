from smtplib import SMTPException
from unittest.mock import patch

from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.test import override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.users.models import User, UserTrigger
from apps.users.services import GoogleAuthenticationError
from apps.users.utils import calculate_calorie_target, calculate_tdee


class RegisterViewTest(APITestCase):
    def test_register_success(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "email": "new@example.com",
                "name": "New User",
                "password": "securepass123",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertIn("user", response.data)
        self.assertEqual(response.data["user"]["email"], "new@example.com")

    def test_register_duplicate_email(self):
        User.objects.create_user(
            email="dup@example.com", name="Existing", password="pass1234"
        )
        response = self.client.post(
            "/api/auth/register/",
            {
                "email": "dup@example.com",
                "name": "New User",
                "password": "securepass123",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_short_password(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "email": "short@example.com",
                "name": "Short Pass",
                "password": "1234567",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_missing_fields(self):
        response = self.client.post(
            "/api/auth/register/", {"email": "only@example.com"}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class LoginViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="login@example.com",
            name="Login User",
            password="testpass123",
        )

    def test_login_success(self):
        response = self.client.post(
            "/api/auth/login/",
            {
                "email": "login@example.com",
                "password": "testpass123",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertIn("user", response.data)

    def test_login_wrong_password(self):
        response = self.client.post(
            "/api/auth/login/",
            {
                "email": "login@example.com",
                "password": "wrongpassword",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_unknown_email(self):
        response = self.client.post(
            "/api/auth/login/",
            {
                "email": "nobody@example.com",
                "password": "testpass123",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class GoogleAuthViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="google@example.com",
            name="Google User",
            password=None,
            is_email_verified=True,
        )

    @patch("apps.users.views.authenticate_google_user")
    def test_google_auth_success(self, authenticate_google_user):
        authenticate_google_user.return_value = self.user

        response = self.client.post(
            "/api/auth/google/", {"credential": "google-id-token"}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["email"], self.user.email)
        authenticate_google_user.assert_called_once_with(credential="google-id-token")

    def test_google_auth_requires_credential(self):
        response = self.client.post("/api/auth/google/", {})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("apps.users.views.authenticate_google_user")
    def test_google_auth_rejects_invalid_credential(self, authenticate_google_user):
        authenticate_google_user.side_effect = GoogleAuthenticationError(
            "Invalid Google credential."
        )

        response = self.client.post("/api/auth/google/", {"credential": "invalid"})

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class MeViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="me@example.com",
            name="Me User",
            password="testpass123",
        )

    def test_me_unauthenticated(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_authenticated(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["email"], self.user.email)

    def test_me_includes_free_monthly_scan_limit(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["data"]["free_monthly_scan_limit"], FREE_MONTHLY_SCAN_LIMIT
        )


class OnboardingViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="onboard@example.com",
            name="Onboard User",
            password="testpass123",
        )
        self.client.force_authenticate(user=self.user)

    def test_onboarding_sets_complete_and_tdee(self):
        response = self.client.post(
            "/api/auth/onboarding/",
            {
                "weight_kg": 60,
                "height_cm": 165,
                "age": 30,
                "activity_level": "sedentary",
                "fit_goal": "maintain",
                "is_celiaca": True,
                "is_diabetica": False,
                "is_lactosa": False,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.onboarding_complete)
        self.assertIsNotNone(self.user.tdee_kcal)
        self.assertEqual(self.user.tdee_kcal, 1584)
        self.assertTrue(self.user.is_celiaca)

    def test_onboarding_unauthenticated(self):
        self.client.force_authenticate(user=None)
        response = self.client.post("/api/auth/onboarding/", {"weight_kg": 60})
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_onboarding_invalid_data(self):
        response = self.client.post(
            "/api/auth/onboarding/",
            {
                "weight_kg": -10,
                "height_cm": 165,
                "age": 30,
                "activity_level": "sedentary",
                "fit_goal": "maintain",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class ProfileUpdateViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="profile@example.com",
            name="Profile User",
            password="testpass123",
        )
        self.user.weight_kg = 60
        self.user.height_cm = 165
        self.user.age = 30
        self.user.activity_level = "sedentary"
        self.user.fit_goal = "maintain"
        self.user.tdee_kcal = calculate_tdee(60, 165, 30, "sedentary")
        self.user.daily_calorie_target = calculate_calorie_target(
            self.user.tdee_kcal, "maintain"
        )
        self.user.save()
        self.client.force_authenticate(user=self.user)

    def test_profile_update_name(self):
        response = self.client.patch("/api/auth/profile/", {"name": "Updated Name"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.name, "Updated Name")

    def test_profile_update_email_and_conflict(self):
        other = User.objects.create_user(
            email="other@example.com", name="Other", password="pass"
        )
        response = self.client.patch(
            "/api/auth/profile/", {"email": "newmail@example.com"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "newmail@example.com")

        conflict = self.client.patch(
            "/api/auth/profile/", {"email": other.email.upper()}
        )
        self.assertEqual(conflict.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", conflict.data["detail"])

    def test_profile_update_avatar_url(self):
        import base64
        import io

        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (2, 2), color=(120, 80, 200)).save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        data_uri = f"data:image/png;base64,{b64}"

        response = self.client.patch(
            "/api/auth/profile/",
            {"avatar_url": data_uri, "age": None, "weight_kg": None, "height_cm": None},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_url, data_uri)

        # Reject SVG / script / fake image headers
        for bad_uri in (
            "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Pjwvc2NyaXB0Pjwvc3ZnPg==",
            "data:image/png;base64,"
            + base64.b64encode(b"#!/bin/bash\nrm -rf /").decode(),
            "javascript:alert(1)",
        ):
            bad_res = self.client.patch(
                "/api/auth/profile/", {"avatar_url": bad_uri}, format="json"
            )
            self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        cleared = self.client.patch("/api/auth/profile/", {"avatar_url": ""})
        self.assertEqual(cleared.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_url, "")

    def test_profile_update_recalculates_tdee(self):
        original_tdee = self.user.tdee_kcal
        response = self.client.patch("/api/auth/profile/", {"weight_kg": 70})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        expected_tdee = calculate_tdee(70, 165, 30, "sedentary")
        self.assertEqual(self.user.tdee_kcal, expected_tdee)
        self.assertNotEqual(self.user.tdee_kcal, original_tdee)

    def test_profile_exposes_macro_targets(self):
        # TDEE 1584: 72 g of protein, half the calories in carbs.
        data = self.client.get("/api/auth/me/").data["data"]
        self.assertEqual(
            data["macro_targets"], {"protein_g": 72, "carbs_g": 198, "fat_g": 56}
        )

        response = self.client.patch(
            "/api/auth/profile/", {"weight_kg": None}, format="json"
        )
        self.assertIsNone(response.data["data"]["macro_targets"])

    def test_macro_targets_are_read_only(self):
        response = self.client.patch(
            "/api/auth/profile/", {"macro_targets": {"protein_g": 1}}, format="json"
        )
        self.assertEqual(response.data["data"]["macro_targets"]["protein_g"], 72)

    def test_profile_update_birth_date_calculates_age(self):
        from datetime import date, timedelta

        response = self.client.patch("/api/auth/profile/", {"birth_date": "1996-05-15"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        today = date.today()
        expected_age = today.year - 1996 - ((today.month, today.day) < (5, 15))
        self.assertEqual(self.user.birth_date, date(1996, 5, 15))
        self.assertEqual(self.user.age, expected_age)

        future = (today + timedelta(days=5)).isoformat()
        bad = self.client.patch("/api/auth/profile/", {"birth_date": future})
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_profile_update_unauthenticated(self):
        self.client.force_authenticate(user=None)
        response = self.client.patch("/api/auth/profile/", {"name": "Hacker"})
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class ChangePasswordViewTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="pwtest@example.com",
            name="PW Test",
            password="OldPassword123!",
        )
        self.client.force_authenticate(user=self.user)

    def test_change_password_success(self):
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": "OldPassword123!",
                "new_password": "NewSecurePassword456!",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewSecurePassword456!"))

    def test_change_password_wrong_current(self):
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": "WrongPassword!",
                "new_password": "NewSecurePassword456!",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("OldPassword123!"))

    def test_change_password_too_short(self):
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": "OldPassword123!",
                "new_password": "short",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_change_password_unauthenticated(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": "OldPassword123!",
                "new_password": "NewSecurePassword456!",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


TRIGGERS_URL = "/api/auth/triggers/"


def trigger_url(pk):
    return f"/api/auth/triggers/{pk}/"


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Test User"),
        password="testpass123",
        **kwargs,
    )


LOGOUT_URL = "/api/auth/logout/"
REFRESH_URL = "/api/auth/refresh/"
PASSWORD_RESET_URL = "/api/auth/password-reset/"
PASSWORD_RESET_CONFIRM_URL = "/api/auth/password-reset-confirm/"


class LogoutViewTests(APITestCase):
    """Bug #3: logout must blacklist the refresh token so it can't refresh."""

    def setUp(self):
        self.user = make_user("logout@test.com")
        self.refresh = str(RefreshToken.for_user(self.user))
        self.client.force_authenticate(user=self.user)

    def test_logout_returns_200(self):
        response = self.client.post(
            LOGOUT_URL, {"refresh": self.refresh}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_refresh_after_logout_returns_401(self):
        self.client.post(LOGOUT_URL, {"refresh": self.refresh}, format="json")
        response = self.client.post(
            REFRESH_URL, {"refresh": self.refresh}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_before_logout_works(self):
        response = self.client.post(
            REFRESH_URL, {"refresh": self.refresh}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)

    def test_logout_without_token_returns_400(self):
        response = self.client.post(LOGOUT_URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_logout_invalid_token_returns_400(self):
        response = self.client.post(
            LOGOUT_URL, {"refresh": "not-a-real-token"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class PasswordResetRequestTests(APITestCase):
    """Bug #4: request a reset email without leaking account existence."""

    def setUp(self):
        self.user = make_user("reset@test.com")

    def test_request_existing_email_sends_mail_returns_200(self):
        response = self.client.post(
            PASSWORD_RESET_URL, {"email": "reset@test.com"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("reset@test.com", mail.outbox[0].to)

    def test_request_unknown_email_returns_200_no_mail(self):
        response = self.client.post(
            PASSWORD_RESET_URL, {"email": "nobody@test.com"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

    def _request(self, email):
        response = self.client.post(PASSWORD_RESET_URL, {"email": email}, format="json")
        return response.status_code, response.content

    def test_response_is_identical_for_known_unknown_and_failed_send(self):
        unknown = self._request("nobody@test.com")
        self.assertEqual(unknown[0], status.HTTP_200_OK)
        self.assertEqual(self._request("reset@test.com"), unknown)
        for error in (SMTPException("rejected"), ConnectionRefusedError()):
            with (
                self.subTest(error=error),
                patch("apps.users.services.send_mail", side_effect=error) as send,
                self.assertLogs("apps.users.services", "ERROR") as logs,
            ):
                self.assertEqual(self._request("reset@test.com"), unknown)
                send.assert_called_once()
                self.assertIn("password_reset.request.send_failed", logs.output[0])

    def test_request_malformed_email_returns_400(self):
        response = self.client.post(
            PASSWORD_RESET_URL, {"email": "not-an-email"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class PasswordResetConfirmTests(APITestCase):
    def setUp(self):
        self.user = make_user("confirm@test.com")
        self.uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        self.token = default_token_generator.make_token(self.user)

    def test_valid_token_resets_password(self):
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": self.token, "new_password": "brandnew123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("brandnew123"))

    def test_token_single_use(self):
        self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": self.token, "new_password": "brandnew123"},
            format="json",
        )
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": self.token, "new_password": "another123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(PASSWORD_RESET_TIMEOUT=-1)
    def test_expired_token_returns_400(self):
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": self.token, "new_password": "brandnew123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password("brandnew123"))

    def test_invalid_token_returns_400(self):
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": "bogus-token", "new_password": "brandnew123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_uid_returns_400(self):
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": "###", "token": self.token, "new_password": "brandnew123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_weak_password_returns_400(self):
        response = self.client.post(
            PASSWORD_RESET_CONFIRM_URL,
            {"uid": self.uid, "token": self.token, "new_password": "123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class UserTriggerTests(APITestCase):
    def setUp(self):
        self.user = make_user("triggers@test.com")
        self.other = make_user("other_triggers@test.com")
        self.client.force_authenticate(user=self.user)

    def test_unauthenticated_returns_401(self):
        self.client.force_authenticate(user=None)
        response = self.client.get(TRIGGERS_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_returns_only_own_triggers(self):
        UserTrigger.objects.create(
            user=self.user, ingredient_name="gluten", condition="celiac"
        )
        UserTrigger.objects.create(
            user=self.other, ingredient_name="lactosa", condition="lactose"
        )
        response = self.client.get(TRIGGERS_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["data"]), 1)
        self.assertEqual(response.data["data"][0]["ingredient_name"], "gluten")

    def test_create_trigger_returns_201(self):
        payload = {
            "ingredient_name": "maltodextrina",
            "condition": "celiac",
            "notes": "Me genera síntomas digestivos.",
        }
        response = self.client.post(TRIGGERS_URL, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["data"]["ingredient_name"], "maltodextrina")
        self.assertEqual(response.data["data"]["condition"], "celiac")
        self.assertTrue(response.data["data"]["confirmed"])
        self.assertEqual(UserTrigger.objects.filter(user=self.user).count(), 1)

    def test_create_duplicate_returns_400(self):
        UserTrigger.objects.create(
            user=self.user, ingredient_name="gluten", condition="celiac"
        )
        response = self.client.post(
            TRIGGERS_URL,
            {"ingredient_name": "gluten", "condition": "celiac"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_invalid_condition_returns_400(self):
        response = self.client.post(
            TRIGGERS_URL,
            {"ingredient_name": "gluten", "condition": "pollen"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_delete_own_trigger_returns_204(self):
        trigger = UserTrigger.objects.create(
            user=self.user, ingredient_name="caseína", condition="lactose"
        )
        response = self.client.delete(trigger_url(trigger.pk))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(UserTrigger.objects.filter(pk=trigger.pk).exists())

    def test_delete_other_users_trigger_returns_404(self):
        trigger = UserTrigger.objects.create(
            user=self.other, ingredient_name="caseína", condition="lactose"
        )
        response = self.client.delete(trigger_url(trigger.pk))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(UserTrigger.objects.filter(pk=trigger.pk).exists())
