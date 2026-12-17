from django.test import TestCase

from apps.payments.models import Subscription
from apps.users.models import User


def make_user(email="model@test.com", **kwargs):
    return User.objects.create_user(
        email=email,
        name=kwargs.pop("name", "Model User"),
        password="testpass123",
        **kwargs,
    )


class SubscriptionModelTests(TestCase):
    def test_new_user_gets_free_active_subscription(self):
        user = make_user()
        sub = user.subscription
        self.assertEqual(sub.plan, Subscription.PLAN_FREE)
        self.assertEqual(sub.status, Subscription.STATUS_ACTIVE)
        self.assertIsNone(sub.payment_method)
        self.assertIsNone(sub.current_period_end)

    def test_only_one_subscription_per_user(self):
        user = make_user()
        self.assertEqual(Subscription.objects.filter(user=user).count(), 1)

    def test_is_pro_property(self):
        user = make_user()
        sub = user.subscription
        self.assertFalse(sub.is_pro)

        sub.plan = Subscription.PLAN_PRO
        sub.status = Subscription.STATUS_ACTIVE
        self.assertTrue(sub.is_pro)

        sub.status = Subscription.STATUS_EXPIRED
        self.assertFalse(sub.is_pro)

    def test_str(self):
        user = make_user(email="str@test.com")
        self.assertIn("str@test.com", str(user.subscription))
        self.assertIn("free", str(user.subscription))
