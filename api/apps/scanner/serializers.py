from rest_framework import serializers

from apps.scanner.models import ScanEntry

MEDIA_TYPE_CHOICES = [
    ("image/jpeg", "JPEG"),
    ("image/png", "PNG"),
    ("image/webp", "WebP"),
]


class ScanEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = ScanEntry
        fields = [
            "id",
            "product_name",
            "brand",
            "verdict",
            "risk_level",
            "unreadable_reason",
            "cross_contamination_warning",
            "triggered_conditions",
            "condition_evaluations",
            "hidden_ingredients",
            "ingredient_details",
            "suggested_complements",
            "complement_details",
            "macros",
            "analysis_text",
            "thumbnail_url",
            "tokens_used",
            "idempotency_key",
            "synced_at",
            "created_at",
        ]
        read_only_fields = fields


class ScanEntryCreateSerializer(serializers.Serializer):
    image_base64 = serializers.CharField(write_only=True, trim_whitespace=False)
    media_type = serializers.ChoiceField(
        choices=MEDIA_TYPE_CHOICES,
        default="image/jpeg",
    )
    idempotency_key = serializers.UUIDField(required=False, allow_null=True)

    def validate_image_base64(self, value):
        if not value.strip():
            raise serializers.ValidationError("Image data is required.")
        return value


class ScanEntryResponseSerializer(serializers.Serializer):
    data = ScanEntrySerializer()
    message = serializers.CharField()


class AvoidFoodsQuerySerializer(serializers.Serializer):
    verdict = serializers.ChoiceField(
        choices=ScanEntry.AVOID_VERDICTS, required=False, allow_blank=True
    )
    search = serializers.CharField(required=False, allow_blank=True)


class AvoidFoodsCountsSerializer(serializers.Serializer):
    all = serializers.IntegerField()
    no = serializers.IntegerField()
    caution = serializers.IntegerField()


class AvoidFoodsPageSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = ScanEntrySerializer(many=True)
    counts = AvoidFoodsCountsSerializer()
