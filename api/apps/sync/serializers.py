from rest_framework import serializers

from apps.sync.models import PendingOperation

_OPERATION_TYPES = [choice[0] for choice in PendingOperation.OP_CHOICES]


class PendingOperationInputSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=_OPERATION_TYPES)
    endpoint = serializers.CharField(required=False, allow_blank=True, max_length=255)
    payload = serializers.DictField(required=False)
    idempotency_key = serializers.UUIDField()


class BatchSyncRequestSerializer(serializers.Serializer):
    operations = PendingOperationInputSerializer(many=True)

    def validate_operations(self, value):
        if not value:
            raise serializers.ValidationError("operations must be a non-empty list.")
        if len(value) > 100:
            raise serializers.ValidationError("Max 100 operations per batch.")
        return value


class PendingOperationSerializer(serializers.ModelSerializer):
    class Meta:
        model = PendingOperation
        fields = [
            "id",
            "idempotency_key",
            "operation_type",
            "endpoint",
            "status",
            "result_id",
            "error",
            "created_at",
            "synced_at",
        ]
        read_only_fields = fields


class BatchSyncedItemSerializer(serializers.Serializer):
    index = serializers.IntegerField()
    idempotency_key = serializers.UUIDField()
    type = serializers.CharField()
    result = serializers.DictField(required=False, allow_null=True)


class BatchFailedItemSerializer(serializers.Serializer):
    index = serializers.IntegerField()
    idempotency_key = serializers.UUIDField()
    error = serializers.CharField()


class BatchSyncResultSerializer(serializers.Serializer):
    synced = BatchSyncedItemSerializer(many=True)
    failed = BatchFailedItemSerializer(many=True)


class BatchSyncResponseSerializer(serializers.Serializer):
    data = BatchSyncResultSerializer()
    message = serializers.CharField()
