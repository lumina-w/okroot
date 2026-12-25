from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.payments import services
from apps.payments.constants import SCAN_QUOTA_PERIOD
from apps.payments.models import Subscription


class SubscriptionSerializer(serializers.ModelSerializer):
    """Read-only view of a user's plan, for GET /api/payments/subscription/.

    Quota fields reflect the monthly free-tier allowance. ``scans_limit`` and
    ``scans_remaining`` are ``null`` for Pro (unlimited). The view applies the
    lazy monthly reset before serializing, so ``scans_used`` is current.

    ``is_pro`` is the derived ``plan == pro AND status == active`` flag, exposed
    so the frontend doesn't recompute it. ``period_end`` is an alias of
    ``current_period_end`` kept alongside the original for the unified contract.
    ``can_manage`` says whether the cancel and resume endpoints apply.
    """

    is_pro = serializers.BooleanField(read_only=True)
    can_manage = serializers.BooleanField(read_only=True)
    period_end = serializers.DateTimeField(source="current_period_end", read_only=True)
    scans_limit = serializers.SerializerMethodField()
    scans_remaining = serializers.SerializerMethodField()
    period = serializers.SerializerMethodField()
    resets_at = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = [
            "plan",
            "status",
            "is_pro",
            "current_period_end",
            "period_end",
            "cancel_at_period_end",
            "can_manage",
            "payment_method",
            "scans_used",
            "scans_limit",
            "scans_remaining",
            "period",
            "resets_at",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_scans_limit(self, obj):
        return services.monthly_scan_limit(obj)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_scans_remaining(self, obj):
        return services.scans_remaining(obj)

    @extend_schema_field(serializers.CharField())
    def get_period(self, obj):
        return SCAN_QUOTA_PERIOD

    @extend_schema_field(serializers.DateTimeField())
    def get_resets_at(self, obj):
        return services.scan_period_resets_at()


class CheckoutRequestSerializer(serializers.Serializer):
    """Body for both checkout endpoints. Only the Pro plan is purchasable."""

    plan = serializers.ChoiceField(choices=[Subscription.PLAN_PRO])


class CheckoutDataSerializer(serializers.Serializer):
    checkout_url = serializers.URLField()


class CheckoutResponseSerializer(serializers.Serializer):
    data = CheckoutDataSerializer()
    message = serializers.CharField()


class SubscriptionResponseSerializer(serializers.Serializer):
    data = SubscriptionSerializer()
    message = serializers.CharField()


class PaymentErrorResponseSerializer(serializers.Serializer):
    error = serializers.CharField()
    detail = serializers.JSONField()


class ProRequiredResponseSerializer(serializers.Serializer):
    error = serializers.CharField()
    detail = serializers.CharField()
    code = serializers.CharField()
