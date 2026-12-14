"""Give every new user a free subscription the moment they register.

A ``post_save`` receiver keeps this automatic across every creation path
(register endpoint, ``createsuperuser``, tests) so no view has to remember to
do it. It only fires on creation and uses ``get_or_create`` so re-saves and
fixtures never produce duplicates.
"""

from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from apps.payments.models import Subscription


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_free_subscription(sender, instance, created, **kwargs):
    if not created:
        return
    Subscription.objects.get_or_create(
        user=instance,
        defaults={
            "plan": Subscription.PLAN_FREE,
            "status": Subscription.STATUS_ACTIVE,
        },
    )
