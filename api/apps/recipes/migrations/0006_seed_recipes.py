from django.db import migrations


def seed_forwards(apps, schema_editor):
    """Populate the curated recipe catalog (idempotent, skipped under tests)."""
    from apps.recipes.seed_data import seed_recipes

    Recipe = apps.get_model("recipes", "Recipe")
    seed_recipes(Recipe, skip_in_tests=True)


def seed_backwards(apps, schema_editor):
    """Seed data is reference content; reversing is a no-op."""


class Migration(migrations.Migration):
    dependencies = [
        ("recipes", "0005_alter_recipefavorite_options_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_forwards, seed_backwards),
    ]
