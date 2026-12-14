from rest_framework import serializers

from apps.market.models import BaseFood, MarketItem, WeeklyMarket


class BaseFoodSerializer(serializers.ModelSerializer):
    class Meta:
        model = BaseFood
        fields = [
            "id",
            "name",
            "category",
            "default_unit",
            "is_sin_tacc",
            "is_sin_lactosa",
            "is_sin_azucar",
            "is_bajo_ig",
        ]
        read_only_fields = ["id"]


class MarketItemSerializer(serializers.ModelSerializer):
    base_food = BaseFoodSerializer(read_only=True)

    class Meta:
        model = MarketItem
        fields = [
            "id",
            "name",
            "quantity",
            "unit",
            "source",
            "base_food",
            "is_purchased",
        ]
        read_only_fields = ["id", "source", "base_food"]


class MarketItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = MarketItem
        fields = ["name", "quantity", "unit", "is_purchased"]
        extra_kwargs = {
            "name": {"required": False},
        }

    def validate(self, attrs):
        if not self.instance and not attrs.get("name"):
            raise serializers.ValidationError(
                {"name": "This field is required on create."}
            )
        return attrs


class WeeklyMarketSerializer(serializers.ModelSerializer):
    items = MarketItemSerializer(many=True, read_only=True)

    class Meta:
        model = WeeklyMarket
        fields = ["id", "week_start", "generated_at", "items"]
        read_only_fields = ["id", "generated_at"]


class WeeklyMarketResponseSerializer(serializers.Serializer):
    data = WeeklyMarketSerializer()
    message = serializers.CharField()


class BaseFoodListResponseSerializer(serializers.Serializer):
    data = BaseFoodSerializer(many=True)
    message = serializers.CharField()


class MarketItemResponseSerializer(serializers.Serializer):
    data = MarketItemSerializer()
    message = serializers.CharField()
