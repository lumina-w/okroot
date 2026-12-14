from django.apps import AppConfig


class CommercialConfig(AppConfig):
    name = "apps.commercial"
    label = "commercial"
    default_auto_field = "django.db.models.BigAutoField"
    verbose_name = "Commercial integration"

    def ready(self) -> None:
        from django.contrib.auth import get_user_model
        from django.db.models.signals import (
            post_delete,
            post_save,
            pre_delete,
            pre_save,
        )

        from apps.commercial.services.lifecycle import (
            on_subscription_saved,
            on_user_deleted,
            on_user_saved,
            remember_account_id,
            remember_previous_plan,
            remember_previous_status,
        )
        from apps.payments.models import Subscription

        user_model = get_user_model()
        pre_save.connect(
            remember_previous_status, sender=user_model, dispatch_uid="commercial-pre"
        )
        post_save.connect(
            on_user_saved, sender=user_model, dispatch_uid="commercial-saved"
        )
        pre_delete.connect(
            remember_account_id, sender=user_model, dispatch_uid="commercial-key"
        )
        post_delete.connect(
            on_user_deleted, sender=user_model, dispatch_uid="commercial-erased"
        )
        pre_save.connect(
            remember_previous_plan,
            sender=Subscription,
            dispatch_uid="commercial-plan-pre",
        )
        post_save.connect(
            on_subscription_saved,
            sender=Subscription,
            dispatch_uid="commercial-plan-saved",
        )
