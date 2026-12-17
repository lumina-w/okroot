from django.conf import settings
from django.db import models


class BaseFood(models.Model):
    CATEGORY_PROTEIN = "protein"
    CATEGORY_VEGETABLE = "vegetable"
    CATEGORY_GRAIN = "grain"
    CATEGORY_DAIRY = "dairy"
    CATEGORY_FRUIT = "fruit"
    CATEGORY_OTHER = "other"

    CATEGORY_CHOICES = [
        (CATEGORY_PROTEIN, "Proteína"),
        (CATEGORY_VEGETABLE, "Vegetal"),
        (CATEGORY_GRAIN, "Grano"),
        (CATEGORY_DAIRY, "Lácteo"),
        (CATEGORY_FRUIT, "Fruta"),
        (CATEGORY_OTHER, "Otro"),
    ]

    name = models.CharField(max_length=120, unique=True)
    category = models.CharField(max_length=40, choices=CATEGORY_CHOICES)
    default_unit = models.CharField(max_length=20)
    is_sin_tacc = models.BooleanField(default=True)
    is_sin_lactosa = models.BooleanField(default=True)
    is_sin_azucar = models.BooleanField(default=True)
    is_bajo_ig = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "market_base_food"
        ordering = ["name"]
        verbose_name = "Base food"
        verbose_name_plural = "Base foods"

    def __str__(self):
        return self.name


class WeeklyMarket(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="weekly_markets",
    )
    week_start = models.DateField()
    generated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "market_weekly_market"
        unique_together = ["user", "week_start"]
        ordering = ["-week_start"]
        verbose_name = "Weekly market"
        verbose_name_plural = "Weekly markets"

    def __str__(self):
        return f"{self.user.email} — {self.week_start}"


class MarketItem(models.Model):
    SOURCE_BASE = "base"
    SOURCE_FAVORITE = "favorite"
    SOURCE_DIARY = "diary"
    SOURCE_CUSTOM = "custom"

    SOURCE_CHOICES = [
        (SOURCE_BASE, "Base"),
        (SOURCE_FAVORITE, "De receta favorita"),
        (SOURCE_DIARY, "De diario reciente"),
        (SOURCE_CUSTOM, "Agregado por usuario"),
    ]

    market = models.ForeignKey(
        WeeklyMarket,
        on_delete=models.CASCADE,
        related_name="items",
    )
    base_food = models.ForeignKey(
        BaseFood,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        help_text="Link a catálogo base si existe",
    )
    name = models.CharField(max_length=120)
    quantity = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True
    )
    unit = models.CharField(max_length=20, blank=True)
    source = models.CharField(
        max_length=20, choices=SOURCE_CHOICES, default=SOURCE_CUSTOM
    )
    is_purchased = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "market_item"
        ordering = ["source", "name"]
        verbose_name = "Market item"
        verbose_name_plural = "Market items"

    def __str__(self):
        return f"{self.name} ({self.source})"
