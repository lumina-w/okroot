from datetime import UTC, date, datetime, timedelta
from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.payments import services
from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT, PRO_PERIOD_DAYS
from apps.payments.models import Subscription
from apps.users.models import User


def make_user(email="svc@test.com", **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Svc User"),
        password="testpass123",
        **kwargs,
    )


def stripe_state(subscription_id, *, status="active", days=30, **fields):
    """A Stripe subscription as the API returns it, with the period on the item."""
    now = int(timezone.now().timestamp())
    return {
        "id": subscription_id,
        "status": status,
        "cancel_at_period_end": False,
        "cancel_at": None,
        "items": {
            "data": [
                {
                    "current_period_start": now,
                    "current_period_end": now + days * 86400,
                }
            ]
        },
        **fields,
    }


class FakeStripeMixin:
    """Serves ``self.stripe_states`` as the current state held by Stripe."""

    def setUp(self):
        super().setUp()
        self.stripe_states = {}
        patcher = patch("apps.payments.services._stripe")
        self.stripe = patcher.start().return_value
        self.addCleanup(patcher.stop)
        self.stripe.Subscription.retrieve.side_effect = self.stripe_states.__getitem__

    def stripe_has(self, subscription_id, **fields):
        self.stripe_states[subscription_id] = stripe_state(subscription_id, **fields)


class GetSubscriptionTests(TestCase):
    def test_returns_existing(self):
        user = make_user()
        sub = services.get_subscription(user)
        self.assertEqual(sub, user.subscription)

    def test_creates_when_missing(self):
        user = make_user()
        Subscription.objects.filter(user=user).delete()
        sub = services.get_subscription(user)
        self.assertEqual(sub.plan, Subscription.PLAN_FREE)


class ScanQuotaTests(TestCase):
    def setUp(self):
        self.user = make_user("quota-svc@test.com")
        self.sub = services.get_subscription(self.user)

    def _this_month(self):
        return timezone.now().date().replace(day=1)

    def test_check_passes_below_limit(self):
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT - 1
        self.sub.scans_period_start = self._this_month()
        self.sub.save()
        # Does not raise.
        services.check_scan_quota(self.user)

    def test_check_raises_at_limit(self):
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        self.sub.scans_period_start = self._this_month()
        self.sub.save()
        with self.assertRaises(services.ScanQuotaExceeded):
            services.check_scan_quota(self.user)

    def test_pro_never_raises(self):
        services.activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_q",
        )
        self.sub.refresh_from_db()
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT + 100
        self.sub.save()
        services.check_scan_quota(self.user)  # no raise

    def test_increment_advances_counter(self):
        services.increment_scan_usage(self.user)
        services.increment_scan_usage(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 2)
        self.assertEqual(self.sub.scans_period_start, self._this_month())

    def test_stale_period_resets_on_check(self):
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        self.sub.scans_period_start = self._this_month() - timedelta(days=40)
        self.sub.save()
        services.check_scan_quota(self.user)  # triggers lazy reset, no raise
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 0)
        self.assertEqual(self.sub.scans_period_start, self._this_month())

    def test_remaining_and_limit_for_free(self):
        self.sub.scans_used = 5
        self.sub.scans_period_start = self._this_month()
        self.sub.save()
        self.assertEqual(services.monthly_scan_limit(self.sub), FREE_MONTHLY_SCAN_LIMIT)
        self.assertEqual(
            services.scans_remaining(self.sub), FREE_MONTHLY_SCAN_LIMIT - 5
        )

    def test_remaining_and_limit_none_for_pro(self):
        services.activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_q2",
        )
        self.sub.refresh_from_db()
        self.assertIsNone(services.monthly_scan_limit(self.sub))
        self.assertIsNone(services.scans_remaining(self.sub))

    def test_resets_at_is_first_of_next_month_utc(self):
        resets_at = services.scan_period_resets_at()
        self.assertEqual(resets_at.day, 1)
        self.assertEqual(
            (resets_at.hour, resets_at.minute, resets_at.second), (0, 0, 0)
        )
        # Strictly after the current month start.
        self.assertGreater(resets_at.date(), self._this_month())

    def test_period_is_cut_in_utc_not_in_local_time(self):
        # 2026-06-01 01:00 UTC is still May 31 in Bogota.
        now = datetime(2026, 6, 1, 1, 0, tzinfo=UTC)
        with patch("django.utils.timezone.now", return_value=now):
            services.increment_scan_usage(self.user)
            resets_at = services.scan_period_resets_at()
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_period_start, date(2026, 6, 1))
        self.assertEqual(resets_at, datetime(2026, 7, 1, tzinfo=UTC))


class ReserveScanQuotaTests(TestCase):
    def setUp(self):
        self.user = make_user("reserve@test.com")
        self.sub = services.get_subscription(self.user)

    def _this_month(self):
        return timezone.now().date().replace(day=1)

    def test_reserve_consumes_one_scan(self):
        services.reserve_scan_quota(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 1)
        self.assertEqual(self.sub.scans_period_start, self._this_month())

    def test_reserve_raises_at_limit_without_incrementing(self):
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        self.sub.scans_period_start = self._this_month()
        self.sub.save()
        with self.assertRaises(services.ScanQuotaExceeded):
            services.reserve_scan_quota(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, FREE_MONTHLY_SCAN_LIMIT)

    def test_reserve_resets_stale_period_then_consumes(self):
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT
        self.sub.scans_period_start = self._this_month() - timedelta(days=40)
        self.sub.save()
        services.reserve_scan_quota(self.user)  # new month → reset, then +1
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 1)
        self.assertEqual(self.sub.scans_period_start, self._this_month())

    def test_pro_reserve_never_raises(self):
        services.activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_reserve_pro",
        )
        self.sub.refresh_from_db()
        self.sub.scans_used = FREE_MONTHLY_SCAN_LIMIT + 100
        self.sub.save()
        services.reserve_scan_quota(self.user)  # no raise for Pro

    def test_refund_returns_one_scan(self):
        self.sub.scans_used = 3
        self.sub.scans_period_start = self._this_month()
        self.sub.save()
        services.refund_scan_quota(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 2)

    def test_refund_floors_at_zero(self):
        self.assertEqual(self.sub.scans_used, 0)
        services.refund_scan_quota(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 0)

    def test_reserve_then_refund_nets_zero(self):
        services.reserve_scan_quota(self.user)
        services.refund_scan_quota(self.user)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.scans_used, 0)


class ActivateProTests(TestCase):
    def test_activates_and_sets_is_pro(self):
        user = make_user()
        sub = services.activate_pro(
            user=user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id="sub_1",
        )
        user.refresh_from_db()
        self.assertEqual(sub.plan, Subscription.PLAN_PRO)
        self.assertEqual(sub.status, Subscription.STATUS_ACTIVE)
        self.assertEqual(sub.payment_method, Subscription.PAYMENT_STRIPE)
        self.assertEqual(sub.external_subscription_id, "sub_1")
        self.assertTrue(user.is_pro)
        expected_end = timezone.now() + timedelta(days=PRO_PERIOD_DAYS)
        self.assertAlmostEqual(
            sub.current_period_end.timestamp(), expected_end.timestamp(), delta=60
        )

    def test_idempotent_on_duplicate_external_id(self):
        user = make_user()
        first = services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="sub_dup"
        )
        first_end = first.current_period_end
        second = services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="sub_dup"
        )
        self.assertEqual(second.current_period_end, first_end)
        self.assertEqual(Subscription.objects.filter(user=user).count(), 1)

    def test_different_external_id_renews(self):
        user = make_user()
        services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="sub_a"
        )
        sub = services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="sub_b"
        )
        self.assertEqual(sub.external_subscription_id, "sub_b")


class StripeCheckoutTests(TestCase):
    @patch("apps.payments.services.stripe")
    def test_returns_checkout_url(self, mock_stripe):
        mock_stripe.checkout.Session.create.return_value = {
            "url": "https://checkout.stripe.com/xyz",
            "id": "cs_1",
        }
        user = make_user()
        url = services.create_stripe_checkout(user=user, plan="pro")
        self.assertEqual(url, "https://checkout.stripe.com/xyz")


class StripeWebhookProcessTests(FakeStripeMixin, TestCase):
    @override_settings(STRIPE_WEBHOOK_SECRET="whsec_test")
    def test_invalid_signature_returns_none(self):
        self.stripe.Webhook.construct_event.side_effect = Exception("bad sig")
        event = services.verify_and_parse_stripe_event(payload=b"{}", sig_header="bad")
        self.assertIsNone(event)

    def test_checkout_completed_activates_pro(self):
        self.stripe_has("sub_stripe_1", days=31)
        user = make_user()
        event = {
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "client_reference_id": str(user.id),
                    "subscription": "sub_stripe_1",
                }
            },
        }
        services.process_stripe_webhook(event=event)
        user.refresh_from_db()
        self.assertTrue(user.is_pro)
        self.assertEqual(user.subscription.payment_method, Subscription.PAYMENT_STRIPE)
        self.assertEqual(
            int(user.subscription.current_period_end.timestamp()),
            self.stripe_states["sub_stripe_1"]["items"]["data"][0][
                "current_period_end"
            ],
        )

    def test_failed_charge_is_noop(self):
        user = make_user()
        event = {"type": "charge.failed", "data": {"object": {}}}
        services.process_stripe_webhook(event=event)
        user.refresh_from_db()
        self.assertFalse(user.is_pro)


class DowngradeExpiredTests(TestCase):
    def test_expired_pro_is_downgraded_and_emailed(self):
        user = make_user(email="expired@test.com")
        services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="x"
        )
        sub = user.subscription
        sub.current_period_end = timezone.now() - timedelta(days=1)
        sub.save(update_fields=["current_period_end"])

        count = services.downgrade_expired_subscriptions()

        sub.refresh_from_db()
        user.refresh_from_db()
        self.assertEqual(count, 1)
        self.assertEqual(sub.plan, Subscription.PLAN_FREE)
        self.assertEqual(sub.status, Subscription.STATUS_EXPIRED)
        self.assertFalse(user.is_pro)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("expired@test.com", mail.outbox[0].to)

    def test_active_pro_not_downgraded(self):
        user = make_user()
        services.activate_pro(
            user=user, payment_method="stripe", external_subscription_id="y"
        )
        count = services.downgrade_expired_subscriptions()
        user.refresh_from_db()
        self.assertEqual(count, 0)
        self.assertTrue(user.is_pro)


def stripe_invoice(subscription_id, start, end, *, metadata=None, legacy=False):
    """A paid Stripe invoice in the current (``parent``) or legacy shape."""
    invoice = {
        "id": "in_1",
        "lines": {
            "data": [
                {
                    "period": {
                        "start": int(start.timestamp()),
                        "end": int(end.timestamp()),
                    }
                }
            ]
        },
    }
    details = {"subscription": subscription_id, "metadata": metadata or {}}
    if legacy:
        invoice["subscription"] = subscription_id
        invoice["subscription_details"] = {"metadata": metadata or {}}
    else:
        invoice["parent"] = {"subscription_details": details}
    return {"type": "invoice.paid", "data": {"object": invoice}}


class StripeRenewalTests(FakeStripeMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("renew@test.com")
        self.now = timezone.now().replace(microsecond=0)

    def activate(self, external_id="sub_renew"):
        return services.activate_pro(
            user=self.user,
            payment_method=Subscription.PAYMENT_STRIPE,
            external_subscription_id=external_id,
        )

    def test_renewal_extends_period_to_stripe_end(self):
        self.activate()
        end = self.now + timedelta(days=61)
        services.process_stripe_webhook(
            event=stripe_invoice("sub_renew", self.now + timedelta(days=30), end)
        )
        sub = Subscription.objects.get(user=self.user)
        self.assertEqual(sub.current_period_end, end)
        self.assertEqual(sub.current_period_start, self.now + timedelta(days=30))
        self.assertTrue(sub.is_pro)

    def test_legacy_invoice_shape_is_read(self):
        self.activate()
        end = self.now + timedelta(days=61)
        services.process_stripe_webhook(
            event=stripe_invoice("sub_renew", self.now, end, legacy=True)
        )
        self.assertEqual(
            Subscription.objects.get(user=self.user).current_period_end, end
        )

    def test_redelivered_or_older_invoice_never_shortens_period(self):
        self.activate()
        end = self.now + timedelta(days=61)
        event = stripe_invoice("sub_renew", self.now + timedelta(days=30), end)
        services.process_stripe_webhook(event=event)
        services.process_stripe_webhook(event=event)
        services.process_stripe_webhook(
            event=stripe_invoice("sub_renew", self.now, self.now + timedelta(days=5))
        )
        self.assertEqual(
            Subscription.objects.get(user=self.user).current_period_end, end
        )

    def test_reactivates_subscription_downgraded_by_expiry(self):
        sub = self.activate()
        sub.current_period_end = self.now - timedelta(hours=1)
        sub.save()
        services.downgrade_expired_subscriptions()
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_pro)

        self.stripe_has("sub_renew")
        end = self.now + timedelta(days=30)
        services.process_stripe_webhook(
            event=stripe_invoice("sub_renew", self.now, end)
        )
        sub.refresh_from_db()
        self.user.refresh_from_db()
        self.assertTrue(sub.is_pro)
        self.assertEqual(sub.current_period_end, end)
        self.assertTrue(self.user.is_pro)

    def test_invoice_before_checkout_activates_by_metadata(self):
        self.stripe_has("sub_first")
        end = self.now + timedelta(days=31)
        services.process_stripe_webhook(
            event=stripe_invoice(
                "sub_first", self.now, end, metadata={"user_id": str(self.user.id)}
            )
        )
        sub = Subscription.objects.get(user=self.user)
        self.assertTrue(sub.is_pro)
        self.assertEqual(sub.external_subscription_id, "sub_first")
        self.assertEqual(sub.current_period_end, end)

        # The checkout event arriving afterwards keeps Stripe's period.
        self.activate("sub_first")
        sub.refresh_from_db()
        self.assertEqual(sub.current_period_end, end)

    def test_unknown_subscription_is_noop(self):
        result = services.process_stripe_webhook(
            event=stripe_invoice("sub_ghost", self.now, self.now + timedelta(days=30))
        )
        self.assertIsNone(result)
        self.assertFalse(Subscription.objects.get(user=self.user).is_pro)

    def test_period_already_over_is_ignored(self):
        sub = self.activate()
        before = sub.current_period_end
        services.process_stripe_webhook(
            event=stripe_invoice(
                "sub_renew",
                self.now - timedelta(days=60),
                self.now - timedelta(days=30),
            )
        )
        sub.refresh_from_db()
        self.assertEqual(sub.current_period_end, before)

    def test_pending_deletion_is_not_renewed(self):
        sub = self.activate()
        before = sub.current_period_end
        self.user.deletion_requested_at = self.now
        self.user.save(update_fields=["deletion_requested_at"])
        services.process_stripe_webhook(
            event=stripe_invoice("sub_renew", self.now, self.now + timedelta(days=61))
        )
        sub.refresh_from_db()
        self.assertEqual(sub.current_period_end, before)

    def test_checkout_copies_user_id_onto_subscription(self):
        self.stripe.checkout.Session.create.return_value = {
            "url": "https://checkout.stripe.com/xyz",
            "id": "cs_1",
        }
        services.create_stripe_checkout(user=self.user, plan="pro")
        kwargs = self.stripe.checkout.Session.create.call_args.kwargs
        self.assertEqual(
            kwargs["subscription_data"], {"metadata": {"user_id": str(self.user.id)}}
        )


def event(event_type, **data_object):
    return {"type": event_type, "data": {"object": data_object}}


class StripeSubscriptionEventTests(FakeStripeMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user("events@test.com")
        self.now = timezone.now().replace(microsecond=0)

    def process(self, event_type, **data_object):
        return services.process_stripe_webhook(event=event(event_type, **data_object))

    def checkout(self, subscription_id):
        return self.process(
            "checkout.session.completed",
            id="cs_1",
            client_reference_id=str(self.user.pk),
            subscription=subscription_id,
        )

    def invoice(self, subscription_id):
        return services.process_stripe_webhook(
            event=stripe_invoice(
                subscription_id,
                self.now,
                self.now + timedelta(days=31),
                metadata={"user_id": str(self.user.pk)},
            )
        )

    def subscribe(self, subscription_id="sub_1"):
        self.stripe_has(subscription_id)
        self.checkout(subscription_id)
        return self.row()

    def row(self):
        self.user.refresh_from_db()
        row = Subscription.objects.get(user=self.user)
        self.assertEqual(self.user.is_pro, row.is_pro)
        return row

    def test_updated_mirrors_the_state_stripe_has_now(self):
        end = self.subscribe().current_period_end
        self.stripe_has("sub_1", cancel_at_period_end=True, days=60)
        self.process("customer.subscription.updated", id="sub_1")
        row = self.row()
        self.assertTrue(row.is_pro)
        self.assertTrue(row.cancel_at_period_end)
        # Stripe advances the period before the renewal is paid.
        self.assertEqual(row.current_period_end, end)

    def test_older_updated_event_does_not_undo_newer_state(self):
        self.subscribe()
        self.stripe_has("sub_1", cancel_at_period_end=False)
        self.process(
            "customer.subscription.updated", id="sub_1", cancel_at_period_end=True
        )
        self.assertFalse(self.row().cancel_at_period_end)

    def test_cancel_at_the_end_of_the_period_counts_as_cancelled(self):
        self.subscribe()
        self.stripe_has("sub_1")
        state = self.stripe_states["sub_1"]
        end = state["items"]["data"][0]["current_period_end"]
        for cancel_at, expected in ((end, True), (end + 1, False)):
            state["cancel_at"] = cancel_at
            self.process("customer.subscription.updated", id="sub_1")
            self.assertEqual(self.row().cancel_at_period_end, expected)

    def test_deleted_returns_the_account_to_free(self):
        self.subscribe()
        for _ in range(2):
            self.process("customer.subscription.deleted", id="sub_1")
            row = self.row()
            self.assertFalse(row.is_pro)
            self.assertEqual(row.status, Subscription.STATUS_CANCELLED)

    def test_late_events_do_not_revive_a_deleted_subscription(self):
        self.subscribe()
        self.process("customer.subscription.deleted", id="sub_1")
        self.stripe_has("sub_1", status="canceled")
        self.checkout("sub_1")
        self.invoice("sub_1")
        self.process("customer.subscription.updated", id="sub_1")
        self.assertFalse(self.row().is_pro)

    def test_checkout_delivered_after_the_subscription_ended_grants_nothing(self):
        self.stripe_has("sub_1", status="canceled")
        self.process("customer.subscription.deleted", id="sub_1")
        self.checkout("sub_1")
        self.assertFalse(self.row().is_pro)

    def test_deleted_for_an_old_subscription_keeps_the_new_one(self):
        self.subscribe("sub_old")
        self.process("customer.subscription.deleted", id="sub_old")
        self.subscribe("sub_new")
        self.process("customer.subscription.deleted", id="sub_old")
        self.process("customer.subscription.updated", id="sub_old")
        row = self.row()
        self.assertTrue(row.is_pro)
        self.assertEqual(row.external_subscription_id, "sub_new")

    def test_replayed_checkout_never_grants_a_second_period(self):
        self.subscribe()
        Subscription.objects.filter(user=self.user).update(
            current_period_end=self.now - timedelta(days=1)
        )
        services.downgrade_expired_subscriptions()
        self.checkout("sub_1")
        self.assertFalse(self.row().is_pro)

    def test_second_paid_checkout_is_logged_and_keeps_the_first(self):
        before = self.subscribe("sub_1")
        self.stripe_has("sub_2")
        for deliver in (self.checkout, self.invoice):
            with self.assertLogs("apps.payments.services", "ERROR") as logs:
                deliver("sub_2")
            self.assertIn("current=sub_1 duplicate=sub_2", logs.output[0])
        row = self.row()
        self.assertEqual(row.external_subscription_id, "sub_1")
        self.assertEqual(row.current_period_end, before.current_period_end)

    def test_paid_invoice_of_an_incomplete_subscription_is_retried(self):
        self.stripe_has("sub_1", status="incomplete")
        with self.assertRaises(RuntimeError):
            self.invoice("sub_1")
        self.assertFalse(self.row().is_pro)

    def test_checkout_paid_while_the_account_is_being_deleted_does_not_renew(self):
        self.user.deletion_requested_at = self.now
        self.user.save()
        row = self.subscribe()
        self.assertTrue(row.cancel_at_period_end)
        self.stripe.Subscription.modify.assert_called_once_with(
            "sub_1", cancel_at_period_end=True
        )

    def test_events_that_are_not_ours_are_ignored(self):
        self.assertIsNone(self.process("customer.created", id="cus_1"))
        self.assertIsNone(self.process("customer.subscription.deleted", id="sub_x"))
        self.assertIsNone(
            self.process(
                "checkout.session.completed",
                client_reference_id="not-an-id",
                subscription="sub_x",
            )
        )
