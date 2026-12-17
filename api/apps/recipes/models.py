from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class Recipe(models.Model):
    MEAL_BREAKFAST = "breakfast"
    MEAL_LUNCH = "lunch"
    MEAL_DINNER = "dinner"
    MEAL_SNACK = "snack"

    MEAL_TYPES = [
        (MEAL_BREAKFAST, "Desayuno"),
        (MEAL_LUNCH, "Almuerzo"),
        (MEAL_DINNER, "Cena"),
        (MEAL_SNACK, "Snack"),
    ]

    DIFFICULTY_EASY = "easy"
    DIFFICULTY_MEDIUM = "medium"

    DIFFICULTY = [
        (DIFFICULTY_EASY, "Fácil"),
        (DIFFICULTY_MEDIUM, "Media"),
    ]

    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    meal_type = models.CharField(max_length=10, choices=MEAL_TYPES)
    prep_time_min = models.PositiveIntegerField()
    difficulty = models.CharField(max_length=6, choices=DIFFICULTY)
    calories = models.PositiveIntegerField()
    protein_g = models.DecimalField(max_digits=6, decimal_places=1)
    carbs_g = models.DecimalField(max_digits=6, decimal_places=1)
    fat_g = models.DecimalField(max_digits=6, decimal_places=1)
    fiber_g = models.DecimalField(max_digits=6, decimal_places=1)
    is_sin_tacc = models.BooleanField(default=True)
    is_sin_lactosa = models.BooleanField(default=True)
    is_sin_azucar = models.BooleanField(default=True)
    is_bajo_ig = models.BooleanField(default=True)
    ingredients = models.JSONField(default=list)
    steps = models.JSONField(default=list)
    image_url = models.URLField(blank=True, null=True)
    is_published = models.BooleanField(default=True)
    requires_specialty_ingredients = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Recipe"
        verbose_name_plural = "Recipes"

    def __str__(self):
        return f"{self.name} ({self.meal_type})"

    def clean(self):
        errors = {}

        if self.meal_type in {self.MEAL_LUNCH, self.MEAL_DINNER}:
            if self.protein_g < 35:
                errors["protein_g"] = (
                    "Lunch and dinner recipes need at least 35g protein."
                )
            if self.fiber_g < 5:
                errors["fiber_g"] = "Lunch and dinner recipes need at least 5g fiber."
        elif self.meal_type == self.MEAL_BREAKFAST and self.protein_g < 20:
            errors["protein_g"] = "Breakfast recipes need at least 20g protein."
        elif self.meal_type == self.MEAL_SNACK:
            if self.protein_g < 10:
                errors["protein_g"] = "Snack recipes need at least 10g protein."
            if self.calories > 250:
                errors["calories"] = "Snack recipes must be 250 kcal or less."

        if not self.is_sin_tacc:
            errors["is_sin_tacc"] = "Recipes must be sin TACC."
        if not self.is_sin_lactosa:
            errors["is_sin_lactosa"] = "Recipes must be lactose-free."
        if not self.is_sin_azucar:
            errors["is_sin_azucar"] = "Recipes must not include added sugar."

        for field_name in ["ingredients", "steps"]:
            value = getattr(self, field_name)
            if not isinstance(value, list) or not value:
                errors[field_name] = "This field must be a non-empty list."

        if errors:
            raise ValidationError(errors)


class RecipeFavorite(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="favorites",
    )
    recipe = models.ForeignKey(
        Recipe,
        on_delete=models.CASCADE,
        related_name="favorited_by",
    )
    idempotency_key = models.UUIDField(null=True, blank=True, unique=True)
    synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ["user", "recipe"]
        verbose_name = "Recipe favorite"
        verbose_name_plural = "Recipe favorites"

    def __str__(self):
        return f"{self.user.email} → {self.recipe.name}"


class ShoppingListItem(models.Model):
    """
    A user-owned shopping-list item, persisted server-side so the list syncs
    across devices.

    Rotation is 100% client-side: the backend never rotates anything, it only
    stores ``is_rotative`` and ``rotation_index`` exactly as the client sends
    them. There is no ``current_rotation_index`` here on purpose.

    This is independent of the derived shopping list at
    ``GET /api/recipes/shopping-list/`` (built from favorites + diary), which
    is a separate feature and untouched.
    """

    CATEGORY_GRANOS = "granos"
    CATEGORY_PROTEINAS = "proteinas"
    CATEGORY_VERDURAS = "verduras"
    CATEGORY_FRUTAS = "frutas"
    CATEGORY_LACTEOS = "lacteos"
    CATEGORY_CONDIMENTOS = "condimentos"
    CATEGORY_BEBIDAS = "bebidas"
    CATEGORY_SNACKS = "snacks"
    CATEGORY_OTROS = "otros"

    CATEGORY_CHOICES = [
        (CATEGORY_GRANOS, "Granos"),
        (CATEGORY_PROTEINAS, "Proteinas"),
        (CATEGORY_VERDURAS, "Verduras"),
        (CATEGORY_FRUTAS, "Frutas"),
        (CATEGORY_LACTEOS, "Lacteos"),
        (CATEGORY_CONDIMENTOS, "Condimentos"),
        (CATEGORY_BEBIDAS, "Bebidas"),
        (CATEGORY_SNACKS, "Snacks"),
        (CATEGORY_OTROS, "Otros"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shopping_list_items",
    )
    name = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=10, decimal_places=2)
    unit = models.CharField(max_length=32)
    category = models.CharField(max_length=16, choices=CATEGORY_CHOICES)
    is_rotative = models.BooleanField(default=False)
    rotation_index = models.IntegerField(default=0)
    bought = models.BooleanField(default=False)
    idempotency_key = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["category", "name"]
        unique_together = ["user", "idempotency_key"]
        verbose_name = "Shopping list item"
        verbose_name_plural = "Shopping list items"
        constraints = [
            models.CheckConstraint(
                check=models.Q(quantity__gt=0),
                name="shoppinglistitem_quantity_positive",
            ),
        ]

    def __str__(self):
        return f"{self.user.email} → {self.name} ({self.quantity} {self.unit})"
