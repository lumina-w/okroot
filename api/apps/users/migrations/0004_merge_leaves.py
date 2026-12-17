# Merge migration.
#
# Two leaves existed in the users migration graph and both tried to create
# `UserTrigger` / add `User.prefer_local_ingredients`:
#   - 0002_usertrigger
#   - 0003_user_prefer_local_ingredients
#
# This file (originally a duplicate `CreateModel` + `AddField`) is now a
# no-op merge node so subsequent migrations have a single leaf to depend on.
# Pre-existing operations have been removed to keep new databases reproducible.

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0003_user_prefer_local_ingredients"),
    ]

    operations = []
