"""The outbox sequence (PostgreSQL only) and an `AccountKey` for every existing user."""

import uuid

from django.conf import settings
from django.db import migrations


def create_sequence(apps, schema_editor):
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute("CREATE SEQUENCE IF NOT EXISTS commercial_event_seq")


def drop_sequence(apps, schema_editor):
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute("DROP SEQUENCE IF EXISTS commercial_event_seq")


def backfill_keys(apps, schema_editor):
    """No `account.created` event: Lúmina OS loads existing accounts with a full sync."""
    user_model = apps.get_model(settings.AUTH_USER_MODEL)
    account_key = apps.get_model("commercial", "AccountKey")
    existing = set(account_key.objects.values_list("user_id", flat=True))
    account_key.objects.bulk_create(
        [
            account_key(user_id=pk, account_id=uuid.uuid4(), updated_at=joined)
            for pk, joined in user_model.objects.values_list("pk", "date_joined")
            if pk not in existing
        ],
        batch_size=1000,
    )


class Migration(migrations.Migration):
    dependencies = [
        ("commercial", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(create_sequence, drop_sequence),
        migrations.RunPython(backfill_keys, migrations.RunPython.noop),
    ]
