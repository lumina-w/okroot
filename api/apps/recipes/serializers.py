from decimal import Decimal

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.recipes.models import Recipe, RecipeFavorite, ShoppingListItem
from apps.recipes.services import MACRO_FILTERS, RESTRICTION_FILTERS


class RecipeFavoriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = RecipeFavorite
        fields = ["id", "recipe", "idempotency_key", "synced_at"]
        read_only_fields = fields


class RecipeFavoriteCreateSerializer(serializers.Serializer):
    idempotency_key = serializers.UUIDField(required=False, allow_null=True)


class RecipeSerializer(serializers.ModelSerializer):
    is_favorited = serializers.SerializerMethodField()

    class Meta:
        model = Recipe
        fields = [
            "id",
            "name",
            "description",
            "meal_type",
            "prep_time_min",
            "difficulty",
            "calories",
            "protein_g",
            "carbs_g",
            "fat_g",
            "fiber_g",
            "is_sin_tacc",
            "is_sin_lactosa",
            "is_sin_azucar",
            "is_bajo_ig",
            "ingredients",
            "steps",
            "image_url",
            "requires_specialty_ingredients",
            "is_favorited",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.BooleanField())
    def get_is_favorited(self, obj: Recipe) -> bool:
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            favorite_ids = self.context.get("favorite_recipe_ids")
            if favorite_ids is not None:
                return obj.id in favorite_ids
            return RecipeFavorite.objects.filter(user=request.user, recipe=obj).exists()
        return False


class RecipeFavoriteResponseSerializer(serializers.Serializer):
    data = RecipeFavoriteSerializer()
    message = serializers.CharField()


class RecipeResponseSerializer(serializers.Serializer):
    data = RecipeSerializer()
    message = serializers.CharField()


class RecipeShoppingListItemSerializer(serializers.Serializer):
    name = serializers.CharField()
    quantity = serializers.CharField(required=False, allow_blank=True)
    source = serializers.CharField(required=False, allow_blank=True)


class RecipeShoppingListDataSerializer(serializers.Serializer):
    ingredients = serializers.ListField(child=serializers.CharField())
    recipes_included = serializers.ListField(child=serializers.DictField())


class RecipeShoppingListResponseSerializer(serializers.Serializer):
    data = RecipeShoppingListDataSerializer()
    message = serializers.CharField()


class RecipeMacrosSerializer(serializers.Serializer):
    calories = serializers.IntegerField()
    protein_g = serializers.FloatField()
    carbs_g = serializers.FloatField()
    fat_g = serializers.FloatField()
    fiber_g = serializers.FloatField()


class RecipeDietarySerializer(serializers.Serializer):
    is_sin_tacc = serializers.BooleanField()
    is_sin_lactosa = serializers.BooleanField()
    is_sin_azucar = serializers.BooleanField()
    is_bajo_ig = serializers.BooleanField()


class RecipeRecommendationSerializer(serializers.ModelSerializer):
    macros = serializers.SerializerMethodField()
    dietary = serializers.SerializerMethodField()
    is_favorited = serializers.SerializerMethodField()

    class Meta:
        model = Recipe
        fields = [
            "id",
            "name",
            "description",
            "meal_type",
            "difficulty",
            "prep_time_min",
            "image_url",
            "requires_specialty_ingredients",
            "macros",
            "dietary",
            "is_favorited",
        ]
        read_only_fields = fields

    @extend_schema_field(RecipeMacrosSerializer())
    def get_macros(self, obj: Recipe) -> dict:
        return {
            "calories": obj.calories,
            "protein_g": float(obj.protein_g),
            "carbs_g": float(obj.carbs_g),
            "fat_g": float(obj.fat_g),
            "fiber_g": float(obj.fiber_g),
        }

    @extend_schema_field(RecipeDietarySerializer())
    def get_dietary(self, obj: Recipe) -> dict:
        return {
            "is_sin_tacc": obj.is_sin_tacc,
            "is_sin_lactosa": obj.is_sin_lactosa,
            "is_sin_azucar": obj.is_sin_azucar,
            "is_bajo_ig": obj.is_bajo_ig,
        }

    @extend_schema_field(serializers.BooleanField())
    def get_is_favorited(self, obj: Recipe) -> bool:
        favorite_ids = self.context.get("favorite_recipe_ids")
        if favorite_ids is not None:
            return obj.id in favorite_ids
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return RecipeFavorite.objects.filter(user=request.user, recipe=obj).exists()
        return False


def _split_csv_tokens(value: str) -> list[str]:
    return [token.strip().lower() for token in value.split(",") if token.strip()]


class RecipeRecommendFilterSerializer(serializers.Serializer):
    restrictions = serializers.CharField(required=False, allow_blank=True)
    macros = serializers.CharField(required=False, allow_blank=True)
    difficulty = serializers.ChoiceField(
        choices=[choice[0] for choice in Recipe.DIFFICULTY],
        required=False,
    )
    meal_type = serializers.ChoiceField(
        choices=[choice[0] for choice in Recipe.MEAL_TYPES],
        required=False,
    )
    limit = serializers.IntegerField(min_value=1, max_value=20, required=False)

    def validate_restrictions(self, value):
        tokens = _split_csv_tokens(value)
        invalid = [t for t in tokens if t not in RESTRICTION_FILTERS]
        if invalid:
            raise serializers.ValidationError(
                f"Restricciones no válidas: {', '.join(invalid)}."
            )
        # Deduplicate while preserving order.
        return list(dict.fromkeys(tokens))

    def validate_macros(self, value):
        tokens = _split_csv_tokens(value)
        invalid = [t for t in tokens if t not in MACRO_FILTERS]
        if invalid:
            raise serializers.ValidationError(
                f"Preferencias de macros no válidas: {', '.join(invalid)}."
            )
        return list(dict.fromkeys(tokens))


class RecipeRecommendationResponseSerializer(serializers.Serializer):
    data = RecipeRecommendationSerializer(many=True)
    message = serializers.CharField()


class ShoppingListItemSerializer(serializers.ModelSerializer):
    """Output representation of a persisted shopping-list item."""

    class Meta:
        model = ShoppingListItem
        fields = [
            "id",
            "name",
            "quantity",
            "unit",
            "category",
            "is_rotative",
            "rotation_index",
            "bought",
            "idempotency_key",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ShoppingListItemCreateSerializer(serializers.ModelSerializer):
    """Input for creating an item. ``idempotency_key`` is required and stable
    (the client owns it); rotation fields are stored verbatim."""

    class Meta:
        model = ShoppingListItem
        fields = [
            "name",
            "quantity",
            "unit",
            "category",
            "is_rotative",
            "rotation_index",
            "bought",
            "idempotency_key",
        ]
        extra_kwargs = {"idempotency_key": {"required": True, "allow_null": False}}

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError("quantity must be greater than 0.")
        return value


class ShoppingListItemUpdateSerializer(serializers.ModelSerializer):
    """Partial update. ``idempotency_key`` is immutable, so it is excluded."""

    class Meta:
        model = ShoppingListItem
        fields = [
            "name",
            "quantity",
            "unit",
            "category",
            "is_rotative",
            "rotation_index",
            "bought",
        ]
        extra_kwargs = {field: {"required": False} for field in fields}

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError("quantity must be greater than 0.")
        return value


class ShoppingListItemResponseSerializer(serializers.Serializer):
    data = ShoppingListItemSerializer()
    message = serializers.CharField()


class ShoppingListItemsDataSerializer(serializers.Serializer):
    items = ShoppingListItemSerializer(many=True)


class ShoppingListItemsResponseSerializer(serializers.Serializer):
    data = ShoppingListItemsDataSerializer()
    message = serializers.CharField()


class RecipeFilterSerializer(serializers.Serializer):
    meal_type = serializers.ChoiceField(
        choices=[choice[0] for choice in Recipe.MEAL_TYPES],
        required=False,
    )
    min_protein = serializers.DecimalField(
        max_digits=6,
        decimal_places=1,
        min_value=Decimal("0"),
        required=False,
    )
    max_prep = serializers.IntegerField(min_value=1, required=False)
    difficulty = serializers.ChoiceField(
        choices=[choice[0] for choice in Recipe.DIFFICULTY],
        required=False,
    )
    bajo_ig = serializers.BooleanField(required=False)
    favorites = serializers.BooleanField(required=False)
    local_only = serializers.BooleanField(required=False)
