from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.insights.models import WaterLog


class WaterLogSerializer(serializers.ModelSerializer):
    goal_reached = serializers.SerializerMethodField()
    percentage = serializers.SerializerMethodField()

    class Meta:
        model = WaterLog
        fields = ["id", "date", "glasses", "goal_reached", "percentage"]
        read_only_fields = ["id", "date"]

    @extend_schema_field(serializers.BooleanField())
    def get_goal_reached(self, obj: WaterLog) -> bool:
        return obj.goal_reached

    @extend_schema_field(serializers.IntegerField())
    def get_percentage(self, obj: WaterLog) -> int:
        return obj.percentage

    def validate_glasses(self, value):
        if value > 8:
            raise serializers.ValidationError("El máximo permitido es 8 vasos por día.")
        return value


class WeeklySummarySerializer(serializers.Serializer):
    date_from = serializers.DateField(read_only=True)
    date_to = serializers.DateField(read_only=True)
    avg_calories = serializers.FloatField(read_only=True)
    avg_protein = serializers.FloatField(read_only=True)
    avg_carbs = serializers.FloatField(read_only=True)
    avg_fat = serializers.FloatField(read_only=True)
    avg_fiber = serializers.FloatField(read_only=True)
    days_on_target_calories = serializers.IntegerField(read_only=True, allow_null=True)
    days_on_target_protein = serializers.IntegerField(read_only=True, allow_null=True)
    days_logged = serializers.IntegerField(read_only=True)
    current_streak = serializers.IntegerField(read_only=True)
    alerts = serializers.ListField(child=serializers.CharField(), read_only=True)


class GlycemicDaySerializer(serializers.Serializer):
    date = serializers.DateField(read_only=True)
    estimated_gl = serializers.FloatField(read_only=True)
    classification = serializers.ChoiceField(
        choices=["low", "medium", "high"], read_only=True
    )
    total_carbs_g = serializers.FloatField(read_only=True)
    has_recipe_data = serializers.BooleanField(read_only=True)


class GlycemicResponseSerializer(serializers.Serializer):
    days = GlycemicDaySerializer(many=True)
    weekly_avg_gl = serializers.FloatField()
    weekly_classification = serializers.ChoiceField(choices=["low", "medium", "high"])
    alert = serializers.CharField(allow_null=True)


class GlycemicErrorSerializer(serializers.Serializer):
    error = serializers.CharField()


class StreakResponseSerializer(serializers.Serializer):
    current_streak = serializers.IntegerField()
    longest_streak = serializers.IntegerField()
    last_logged = serializers.DateField(allow_null=True)


class ShoppingListRecipeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class ShoppingListResponseSerializer(serializers.Serializer):
    recipes_included = ShoppingListRecipeSerializer(many=True)
    ingredients = serializers.ListField(child=serializers.CharField())


class WeeklySummaryDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    total_calories = serializers.IntegerField()
    total_protein = serializers.FloatField()
    skin_status = serializers.CharField(allow_null=True)
    glucose_mg_dl = serializers.FloatField(allow_null=True)


class SkinAlertSerializer(serializers.Serializer):
    days_count = serializers.IntegerField()
    top_foods = serializers.ListField(child=serializers.CharField())
    message = serializers.CharField()


class WeeklySummaryResponseSerializer(serializers.Serializer):
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    days = WeeklySummaryDaySerializer(many=True)
    avg_calories = serializers.FloatField()
    avg_protein = serializers.FloatField()
    avg_carbs = serializers.FloatField()
    avg_fat = serializers.FloatField()
    avg_fiber = serializers.FloatField()
    days_on_target_calories = serializers.IntegerField(allow_null=True)
    days_on_target_protein = serializers.IntegerField(allow_null=True)
    days_logged = serializers.IntegerField()
    current_streak = serializers.IntegerField()
    alerts = serializers.ListField(child=serializers.CharField())
    skin_alert = SkinAlertSerializer(allow_null=True)
    avg_glucose = serializers.FloatField(required=False, allow_null=True)


class WeeklySummaryEnvelopeSerializer(serializers.Serializer):
    data = WeeklySummaryResponseSerializer()
    message = serializers.CharField()


class StreakEnvelopeSerializer(serializers.Serializer):
    data = StreakResponseSerializer()
    message = serializers.CharField()


class GlycemicEnvelopeSerializer(serializers.Serializer):
    data = GlycemicResponseSerializer()
    message = serializers.CharField()


class WaterLogResponseSerializer(serializers.Serializer):
    data = WaterLogSerializer()
    message = serializers.CharField()


class ShoppingListEnvelopeSerializer(serializers.Serializer):
    data = ShoppingListResponseSerializer()
    message = serializers.CharField()
