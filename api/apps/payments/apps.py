from django.apps import AppConfig


class PaymentsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.payments"
    verbose_name = "Payments & subscriptions"

    def ready(self):
        # Connect the post_save signal that gives every new user a free
        # subscription. Imported here so the receiver registers once the app
        # registry is populated.
        from apps.payments import signals  # noqa: F401
