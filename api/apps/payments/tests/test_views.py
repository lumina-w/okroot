import hashlib
import hmac
import json
import time
from datetime import timedelta
from unittest.mock import patch

import stripe
from django.test import override_settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.test import APITestCase

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.payments.models import Subscription
from apps.payments.services import activate_pro, get_subscription
from apps.payments.tests.test_services import FakeStripeMixin, stripe_state
from apps.users.models import User

STRIPE_CHECKOUT_URL = "/api/payments/checkout/stripe/"
STRIPE_WEBHOOK_URL = "/api/payments/webhook/stripe/"
SUBSCRIPTION_URL = "/api/payments/subscription/"


def make_user(email, **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "View User"),
        password="testpass123",
        **kwargs,
    )


class SubscriptionViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("sub@test.com")

    def test_get_subscription_returns_free_plan(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(SUBSCRIPTION_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["plan"], Subscription.PLAN_FREE)
        self.assertEqual(response.data["data"]["status"], Subscription.STATUS_ACTIVE)

    def test_get_subscription_exposes_monthly_quota_for_free(self):
        self.client.force_authenticate(user=self.user)
        sub = get_subscription(self.user)
        sub.scans_used = 12
        sub.scans_period_start = timezone.now().date().replace(day=1)
        sub.save()

        data = self.client.get(SUBSCRIPTION_URL).data["data"]

        self.assertEqual(data["scans_used"], 12)
        self.assertEqual(data["scans_limit"], FREE_MONTHLY_SCAN_LIMIT)
        self.assertEqual(data["scans_remaining"], FREE_MONTHLY_SCAN_LIMIT - 12)
        self.assertEqual(data["period"], "month")
        # resets_at is the 1st of next month at midnight UTC.
        resets_at = data["resets_at"]
        if isinstance(resets_at, str):
            resets_at = parse_datetime(resets_at)
        self.assertEqual(resets_at.day, 1)
        self.assertEqual(
            (resets_at.hour, resets_at.minute, resets_at.second), (0, 0, 0)
        )

    def test_get_subscription_quota_null_for_pro(self):
        activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_quota_pro",
        )
        self.client.force_authenticate(user=self.user)

        data = self.client.get(SUBSCRIPTION_URL).data["data"]

        self.assertIsNone(data["scans_limit"])
        self.assertIsNone(data["scans_remaining"])
        self.assertEqual(data["period"], "month")

    def test_get_subscription_stale_period_resets_used(self):
        self.client.force_authenticate(user=self.user)
        sub = get_subscription(self.user)
        sub.scans_used = 25
        sub.scans_period_start = timezone.now().date().replace(day=1) - timedelta(
            days=40
        )
        sub.save()

        data = self.client.get(SUBSCRIPTION_URL).data["data"]

        self.assertEqual(data["scans_used"], 0)
        self.assertEqual(data["scans_remaining"], FREE_MONTHLY_SCAN_LIMIT)

    def test_get_subscription_unauthenticated_401(self):
        response = self.client.get(SUBSCRIPTION_URL)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class CheckoutViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("checkout@test.com")
        self.client.force_authenticate(user=self.user)

    @patch("apps.payments.services.stripe")
    def test_stripe_checkout_success(self, mock_stripe):
        mock_stripe.checkout.Session.create.return_value = {
            "url": "https://checkout.stripe.com/1",
            "id": "cs_1",
        }
        response = self.client.post(STRIPE_CHECKOUT_URL, {"plan": "pro"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["data"]["checkout_url"], "https://checkout.stripe.com/1"
        )

    def test_checkout_invalid_plan_400(self):
        response = self.client.post(
            STRIPE_CHECKOUT_URL, {"plan": "free"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_checkout_unauthenticated_401(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(STRIPE_CHECKOUT_URL, {"plan": "pro"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch("apps.payments.services.stripe")
    def test_checkout_provider_failure_returns_502(self, mock_stripe):
        mock_stripe.checkout.Session.create.side_effect = Exception("stripe down")
        response = self.client.post(STRIPE_CHECKOUT_URL, {"plan": "pro"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)

    @patch("apps.payments.services.stripe")
    def test_checkout_when_already_pro_409(self, mock_stripe):
        activate_pro(
            user=self.user, payment_method="stripe", external_subscription_id="sub_1"
        )
        response = self.client.post(STRIPE_CHECKOUT_URL, {"plan": "pro"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(set(response.data), {"error", "detail"})
        mock_stripe.checkout.Session.create.assert_not_called()


class SubscriptionRenewalViewTests(FakeStripeMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("renewal@test.com")
        self.client.force_authenticate(user=self.user)

    def _make_pro(self, external_id="sub_1", method="stripe"):
        activate_pro(
            user=self.user,
            payment_method=method,
            external_subscription_id=external_id,
        )

    def _post(self, action):
        return self.client.post(f"{SUBSCRIPTION_URL}{action}/")

    def test_cancel_keeps_pro_and_resume_restores_the_renewal(self):
        self._make_pro()
        end = get_subscription(self.user).current_period_end
        self.stripe.Subscription.modify.return_value = stripe_state("sub_1")
        for action, cancelled in (
            ("cancel", True),
            ("cancel", True),
            ("resume", False),
            ("resume", False),
        ):
            response = self._post(action)
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            data = response.data["data"]
            self.assertEqual(data["cancel_at_period_end"], cancelled)
            self.assertTrue(data["is_pro"])
            self.assertTrue(data["can_manage"])
            self.stripe.Subscription.modify.assert_called_with(
                "sub_1", cancel_at_period_end=cancelled
            )
            self.assertEqual(
                response.data["data"], self.client.get(SUBSCRIPTION_URL).data["data"]
            )
        self.assertEqual(get_subscription(self.user).current_period_end, end)

    def test_resume_also_clears_a_cancel_date(self):
        self._make_pro()
        self.stripe.Subscription.modify.return_value = stripe_state(
            "sub_1", cancel_at=1
        )
        self.assertEqual(self._post("resume").status_code, status.HTTP_200_OK)
        self.stripe.Subscription.modify.assert_called_with("sub_1", cancel_at="")

    def test_409_without_an_active_stripe_subscription(self):
        def expired():
            self._make_pro()
            Subscription.objects.update(plan="free", status="expired")

        for prepare in (lambda: None, lambda: self._make_pro(None, None), expired):
            prepare()
            self.assertFalse(
                self.client.get(SUBSCRIPTION_URL).data["data"]["can_manage"]
            )
            for action in ("cancel", "resume"):
                response = self._post(action)
                self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
                self.assertEqual(set(response.data), {"error", "detail"})
        self.stripe.Subscription.modify.assert_not_called()

    def test_stripe_failure_502_changes_nothing(self):
        self._make_pro()
        self.stripe.Subscription.modify.side_effect = stripe.APIConnectionError("down")
        self.assertEqual(self._post("cancel").status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertFalse(get_subscription(self.user).cancel_at_period_end)

    def test_resume_after_stripe_ended_it_409_and_downgrades(self):
        self._make_pro()
        self.stripe.Subscription.modify.side_effect = stripe.InvalidRequestError(
            "canceled", None
        )
        self.stripe_has("sub_1", status="canceled")
        self.assertEqual(self._post("resume").status_code, status.HTTP_409_CONFLICT)
        self.assertFalse(get_subscription(self.user).is_pro)

    def test_unauthenticated_401(self):
        self.client.force_authenticate(user=None)
        for action in ("cancel", "resume"):
            self.assertEqual(
                self._post(action).status_code, status.HTTP_401_UNAUTHORIZED
            )


class MercadoPagoRemovedTests(APITestCase):
    """MercadoPago was retired: its checkout and webhook routes no longer exist."""

    def test_mercadopago_routes_are_gone(self):
        self.client.force_authenticate(user=make_user("nomp@test.com"))
        for url in (
            "/api/payments/checkout/mercadopago/",
            "/api/payments/webhook/mercadopago/",
        ):
            response = self.client.post(url, {"plan": "pro"}, format="json")
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class StripeWebhookViewTests(APITestCase):
    def setUp(self):
        self.user = make_user("stripewebhook@test.com")

    @patch("apps.payments.services.stripe")
    def test_valid_webhook_activates_pro(self, mock_stripe):
        mock_stripe.Subscription.retrieve.return_value = stripe_state("sub_1")
        mock_stripe.Webhook.construct_event.return_value = {
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "client_reference_id": str(self.user.id),
                    "subscription": "sub_1",
                }
            },
        }
        response = self.client.post(
            STRIPE_WEBHOOK_URL,
            data=b"{}",
            content_type="application/json",
            HTTP_STRIPE_SIGNATURE="t=1,v1=x",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_pro)

    @override_settings(
        STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET="whsec_test"
    )
    def test_signed_event_parsed_by_real_stripe_activates_pro(self):
        """Exercise the real stripe parser, whose events are not dicts."""
        payload = json.dumps(
            {
                "id": "evt_1",
                "object": "event",
                "type": "checkout.session.completed",
                "data": {
                    "object": {
                        "id": "cs_1",
                        "object": "checkout.session",
                        "client_reference_id": str(self.user.id),
                        "subscription": "sub_real",
                    }
                },
            }
        )
        timestamp = int(time.time())
        digest = hmac.new(
            b"whsec_test", f"{timestamp}.{payload}".encode(), hashlib.sha256
        ).hexdigest()
        with patch(
            "stripe.Subscription.retrieve",
            return_value=stripe.Subscription.construct_from(
                stripe_state("sub_real"), "sk_test_x"
            ),
        ):
            response = self.client.post(
                STRIPE_WEBHOOK_URL,
                data=payload,
                content_type="application/json",
                HTTP_STRIPE_SIGNATURE=f"t={timestamp},v1={digest}",
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_pro)
        self.assertEqual(self.user.subscription.external_subscription_id, "sub_real")

    def _deliver(self, mock_stripe, event_type, data_object):
        mock_stripe.Webhook.construct_event.return_value = {
            "type": event_type,
            "data": {"object": data_object},
        }
        return self.client.post(
            STRIPE_WEBHOOK_URL,
            data=b"{}",
            content_type="application/json",
            HTTP_STRIPE_SIGNATURE="t=1,v1=x",
        )

    @patch("apps.payments.services.stripe")
    def test_processing_failure_returns_500_and_the_retry_activates(self, mock_stripe):
        session = {"client_reference_id": str(self.user.id), "subscription": "sub_1"}
        mock_stripe.Subscription.retrieve.side_effect = stripe.APIConnectionError("x")
        response = self._deliver(mock_stripe, "checkout.session.completed", session)
        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertFalse(get_subscription(self.user).is_pro)

        mock_stripe.Subscription.retrieve.side_effect = None
        mock_stripe.Subscription.retrieve.return_value = stripe_state("sub_1")
        for _ in range(2):
            response = self._deliver(mock_stripe, "checkout.session.completed", session)
            self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(get_subscription(self.user).is_pro)
        mock_stripe.Subscription.retrieve.assert_called_with("sub_1")
        self.assertEqual(mock_stripe.Subscription.retrieve.call_count, 2)

    @patch("apps.payments.services.stripe")
    def test_unknown_event_returns_200(self, mock_stripe):
        response = self._deliver(mock_stripe, "customer.created", {"id": "cus_1"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    @patch("apps.payments.services.stripe")
    def test_invalid_signature_returns_400(self, mock_stripe):
        mock_stripe.Webhook.construct_event.side_effect = Exception("bad sig")
        response = self.client.post(
            STRIPE_WEBHOOK_URL,
            data=b"{}",
            content_type="application/json",
            HTTP_STRIPE_SIGNATURE="bad",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_pro)


# ---------------------------------------------------------------------------
# Plan limit wiring: a Pro subscription lifts the scanner's free-tier cap.
# ---------------------------------------------------------------------------

SCAN_URL = "/api/scanner/analyze/"
VALID_SCAN_PAYLOAD = {"image_base64": "aGVsbG8=", "media_type": "image/jpeg"}


def _mock_scan(*, user, image_base64, media_type="image/jpeg", idempotency_key=None):
    from apps.scanner.models import ScanEntry

    return ScanEntry.objects.create(
        user=user,
        product_name="Mock",
        verdict=ScanEntry.VERDICT_OK,
        analysis_text="ok",
        idempotency_key=idempotency_key,
    )


class PlanLimitIntegrationTests(APITestCase):
    def setUp(self):
        self.free_user = make_user("free@test.com")
        self.pro_user = make_user("pro@test.com")
        activate_pro(
            user=self.pro_user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_pro",
        )
        self.pro_user.refresh_from_db()

    def _fill_scans(self, user, count):
        sub = get_subscription(user)
        sub.scans_used = count
        sub.scans_period_start = timezone.now().date().replace(day=1)
        sub.save()

    @patch("apps.scanner.views.analyze_scan_image", side_effect=_mock_scan)
    def test_free_user_blocked_at_monthly_limit(self, _mock):
        self._fill_scans(self.free_user, FREE_MONTHLY_SCAN_LIMIT)
        self.client.force_authenticate(user=self.free_user)
        response = self.client.post(SCAN_URL, VALID_SCAN_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    @patch("apps.scanner.views.analyze_scan_image", side_effect=_mock_scan)
    def test_pro_user_unlimited(self, _mock):
        self._fill_scans(self.pro_user, FREE_MONTHLY_SCAN_LIMIT + 5)
        self.client.force_authenticate(user=self.pro_user)
        response = self.client.post(SCAN_URL, VALID_SCAN_PAYLOAD, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
