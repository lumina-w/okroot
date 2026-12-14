from django.contrib import admin

from apps.recipes.models import Recipe, RecipeFavorite, ShoppingListItem


@admin.register(Recipe)
class RecipeAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "meal_type",
        "difficulty",
        "protein_g",
        "calories",
        "is_sin_tacc",
        "is_sin_lactosa",
        "is_sin_azucar",
        "requires_specialty_ingredients",
        "is_published",
    ]
    list_filter = [
        "meal_type",
        "difficulty",
        "is_sin_tacc",
        "is_sin_lactosa",
        "is_sin_azucar",
        "is_bajo_ig",
        "requires_specialty_ingredients",
        "is_published",
    ]
    search_fields = ["name"]


@admin.register(RecipeFavorite)
class RecipeFavoriteAdmin(admin.ModelAdmin):
    list_display = ["user", "recipe"]
    search_fields = ["user__email", "recipe__name"]


@admin.register(ShoppingListItem)
class ShoppingListItemAdmin(admin.ModelAdmin):
    list_display = [
        "user",
        "name",
        "quantity",
        "unit",
        "category",
        "is_rotative",
        "rotation_index",
        "bought",
    ]
    list_filter = ["category", "is_rotative", "bought"]
    search_fields = ["user__email", "name"]
