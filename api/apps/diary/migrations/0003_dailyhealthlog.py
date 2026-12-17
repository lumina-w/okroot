# Merge migration.
#
# Two leaves existed in the diary migration graph:
#   - 0002_dailyhealthlog (CreateModel DailyHealthLog with es-AR label choices)
#   - 0002_rename_macro_fields_add_recipe (renames on MealEntry)
#
# This file depends on both, unifying the graph so subsequent migrations
# (e.g. 0005 adding `idempotency_key` / `synced_at` to MealEntry) can apply.
# Operations are empty — DailyHealthLog is created by 0002_dailyhealthlog.

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("diary", "0002_dailyhealthlog"),
        ("diary", "0002_rename_macro_fields_add_recipe"),
    ]

    operations = []
