import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("recipes", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Recipe: add created_at
        migrations.AddField(
            model_name="recipe",
            name="created_at",
            field=models.DateTimeField(auto_now_add=True, default=django.utils.timezone.now),
            preserve_default=False,
        ),
        # Recipe: description → blank=True
        migrations.AlterField(
            model_name="recipe",
            name="description",
            field=models.TextField(blank=True),
        ),
        # Recipe: meal_type max_length + Spanish choices
        migrations.AlterField(
            model_name="recipe",
            name="meal_type",
            field=models.CharField(
                choices=[
                    ("breakfast", "Desayuno"),
                    ("lunch", "Almuerzo"),
                    ("dinner", "Cena"),
                    ("snack", "Snack"),
                ],
                max_length=10,
            ),
        ),
        # Recipe: difficulty max_length + Spanish choices
        migrations.AlterField(
            model_name="recipe",
            name="difficulty",
            field=models.CharField(
                choices=[("easy", "Fácil"), ("medium", "Media")],
                max_length=6,
            ),
        ),
        # Recipe: image_url → null=True
        migrations.AlterField(
            model_name="recipe",
            name="image_url",
            field=models.URLField(blank=True, null=True),
        ),
        # Recipe: is_published default True
        migrations.AlterField(
            model_name="recipe",
            name="is_published",
            field=models.BooleanField(default=True),
        ),
        # Recipe: is_bajo_ig default True
        migrations.AlterField(
            model_name="recipe",
            name="is_bajo_ig",
            field=models.BooleanField(default=True),
        ),
        # Recipe: macro fields decimal_places 2→1
        migrations.AlterField(
            model_name="recipe",
            name="protein_g",
            field=models.DecimalField(decimal_places=1, max_digits=6),
        ),
        migrations.AlterField(
            model_name="recipe",
            name="carbs_g",
            field=models.DecimalField(decimal_places=1, max_digits=6),
        ),
        migrations.AlterField(
            model_name="recipe",
            name="fat_g",
            field=models.DecimalField(decimal_places=1, max_digits=6),
        ),
        migrations.AlterField(
            model_name="recipe",
            name="fiber_g",
            field=models.DecimalField(decimal_places=1, max_digits=6),
        ),
        # RecipeFavorite: remove created_at
        migrations.RemoveField(
            model_name="recipefavorite",
            name="created_at",
        ),
        # RecipeFavorite: remove old ordering (had -created_at)
        migrations.AlterModelOptions(
            name="recipefavorite",
            options={
                "verbose_name": "Recipe favorite",
                "verbose_name_plural": "Recipe favorites",
            },
        ),
        # RecipeFavorite: user related_name recipe_favorites → favorites
        migrations.AlterField(
            model_name="recipefavorite",
            name="user",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="favorites",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        # RecipeFavorite: recipe related_name favorites → favorited_by
        migrations.AlterField(
            model_name="recipefavorite",
            name="recipe",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="favorited_by",
                to="recipes.recipe",
            ),
        ),
    ]
