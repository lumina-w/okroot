# Merge migration.
#
# Two leaves existed in the recipes migration graph:
#   - 0002_align_fields_and_related_names (alters Recipe + RecipeFavorite)
#   - the original 0002_recipeingredient_recipefavorite (re-created RecipeFavorite
#     and added a never-used `RecipeIngredient` model)
#   - 0003_recipe_requires_specialty_ingredients (adds requires_specialty_ingredients)
#
# This file is now a no-op merge node so subsequent migrations have a single
# leaf to depend on. The original `RecipeIngredient` model was never wired up
# in `apps/recipes/models.py` and is intentionally not recreated here.

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("recipes", "0002_align_fields_and_related_names"),
        ("recipes", "0003_recipe_requires_specialty_ingredients"),
    ]

    operations = []
