from decimal import Decimal

from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.diary.models import DailyHealthLog, DayLog, MealEntry
from apps.recipes.models import Recipe


class MealEntrySerializer(serializers.ModelSerializer):
    date = serializers.DateField(source="day_log.date", read_only=True)

    class Meta:
        model = MealEntry
        fields = [
            "id",
            "date",
            "meal_type",
            "food_name",
            "quantity",
            "unit",
            "estimated_calories",
            "protein_g",
            "carbs_g",
            "fat_g",
            "fiber_g",
            "recipe",
            "notes",
            "idempotency_key",
            "synced_at",
        ]
        read_only_fields = fields


class MealEntryWriteSerializer(serializers.ModelSerializer):
    date = serializers.DateField(required=False)
    recipe = serializers.PrimaryKeyRelatedField(
        queryset=Recipe.objects.all(),
        allow_null=True,
        required=False,
    )
    idempotency_key = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = MealEntry
        fields = [
            "date",
            "meal_type",
            "food_name",
            "quantity",
            "unit",
            "estimated_calories",
            "protein_g",
            "carbs_g",
            "fat_g",
            "fiber_g",
            "recipe",
            "notes",
            "idempotency_key",
        ]
        extra_kwargs = {
            "meal_type": {"required": False},
            "food_name": {"required": False},
            "quantity": {
                "required": False,
                "allow_null": True,
                "min_value": Decimal("0.0"),
            },
            "unit": {"required": False, "allow_blank": True},
            "estimated_calories": {
                "required": False,
                "allow_null": True,
                "min_value": 0,
            },
            "protein_g": {
                "required": False,
                "allow_null": True,
                "min_value": Decimal("0.0"),
            },
            "carbs_g": {
                "required": False,
                "allow_null": True,
                "min_value": Decimal("0.0"),
            },
            "fat_g": {
                "required": False,
                "allow_null": True,
                "min_value": Decimal("0.0"),
            },
            "fiber_g": {
                "required": False,
                "allow_null": True,
                "min_value": Decimal("0.0"),
            },
            "notes": {"required": False, "allow_blank": True},
        }

    def validate_food_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Food name is required.")
        return value

    def validate_notes(self, value):
        return value.strip()

    def validate(self, attrs):
        if self.instance is None:
            missing_fields = [
                field for field in ["meal_type", "food_name"] if field not in attrs
            ]
            if missing_fields:
                raise serializers.ValidationError(
                    dict.fromkeys(missing_fields, "This field is required.")
                )
        return attrs

    def update(self, instance, validated_data):
        date = validated_data.pop("date", None)
        # idempotency_key is immutable once set — only meaningful at create time.
        validated_data.pop("idempotency_key", None)
        if date is not None:
            day_log, _ = DayLog.objects.get_or_create(
                user=instance.day_log.user,
                date=date,
            )
            instance.day_log = day_log

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()
        return instance


class DayLogSerializer(serializers.ModelSerializer):
    entries = MealEntrySerializer(many=True, read_only=True)
    total_calories = serializers.SerializerMethodField()
    total_protein = serializers.SerializerMethodField()
    total_carbs = serializers.SerializerMethodField()
    total_fat = serializers.SerializerMethodField()
    total_fiber = serializers.SerializerMethodField()

    class Meta:
        model = DayLog
        fields = [
            "id",
            "date",
            "entries",
            "total_calories",
            "total_protein",
            "total_carbs",
            "total_fat",
            "total_fiber",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.IntegerField())
    def get_total_calories(self, obj: DayLog) -> int:
        return obj.total_calories

    @extend_schema_field(serializers.DecimalField(max_digits=8, decimal_places=1))
    def get_total_protein(self, obj: DayLog):
        return obj.total_protein

    @extend_schema_field(serializers.DecimalField(max_digits=8, decimal_places=1))
    def get_total_carbs(self, obj: DayLog):
        return obj.total_carbs

    @extend_schema_field(serializers.DecimalField(max_digits=8, decimal_places=1))
    def get_total_fat(self, obj: DayLog):
        return obj.total_fat

    @extend_schema_field(serializers.DecimalField(max_digits=8, decimal_places=1))
    def get_total_fiber(self, obj: DayLog):
        return obj.total_fiber


class DayMealCreateDataSerializer(serializers.Serializer):
    meal_entry = MealEntrySerializer()
    day_log = DayLogSerializer()


class DayMealCreateResponseSerializer(serializers.Serializer):
    data = DayMealCreateDataSerializer()
    message = serializers.CharField()


class DayLogResponseSerializer(serializers.Serializer):
    data = DayLogSerializer()
    message = serializers.CharField()


class MealEntryResponseSerializer(serializers.Serializer):
    data = MealEntrySerializer()
    message = serializers.CharField()


class WeekDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    total_calories = serializers.IntegerField()
    total_protein = serializers.DecimalField(max_digits=8, decimal_places=1)
    total_carbs = serializers.DecimalField(max_digits=8, decimal_places=1)
    total_fat = serializers.DecimalField(max_digits=8, decimal_places=1)
    total_fiber = serializers.DecimalField(max_digits=8, decimal_places=1)
    entries_count = serializers.IntegerField()


class WeekSummarySerializer(serializers.Serializer):
    days = WeekDaySerializer(many=True)


class WeekSummaryResponseSerializer(serializers.Serializer):
    data = WeekSummarySerializer()
    message = serializers.CharField()


class DailyHealthLogSerializer(serializers.ModelSerializer):
    date = serializers.DateField(required=False)

    class Meta:
        model = DailyHealthLog
        fields = [
            "id",
            "date",
            "skin_status",
            "glucose_mg_dl",
            "energy_level",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_energy_level(self, value):
        if value is not None and not (1 <= value <= 5):
            raise serializers.ValidationError("energy_level debe ser entre 1 y 5.")
        return value

    def validate_glucose_mg_dl(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("La glucosa no puede ser negativa.")
        return value

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and getattr(request.user, "is_diabetica", False):
            from collections import OrderedDict

            reordered = OrderedDict()
            reordered["glucose_mg_dl"] = data.get("glucose_mg_dl")
            for key, value in data.items():
                if key != "glucose_mg_dl":
                    reordered[key] = value
            return reordered
        return data


class DateQuerySerializer(serializers.Serializer):
    date = serializers.DateField(required=False)


def get_requested_date(request):
    serializer = DateQuerySerializer(data=request.query_params)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data.get("date", timezone.localdate())


class DailyHealthLogWeekDataSerializer(serializers.Serializer):
    days = DailyHealthLogSerializer(many=True)
    avg_glucose = serializers.FloatField(required=False, allow_null=True)


class DailyHealthLogWeekResponseSerializer(serializers.Serializer):
    data = DailyHealthLogWeekDataSerializer()
    message = serializers.CharField()


class DailyHealthLogResponseSerializer(serializers.Serializer):
    data = DailyHealthLogSerializer()
    message = serializers.CharField()
