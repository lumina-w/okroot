from django.core.management.base import BaseCommand

from apps.recipes.models import Recipe

# Re-exported for backwards compatibility with existing imports/tests.
from apps.recipes.seed_data import RECIPES, _has_specialty, seed_recipes

__all__ = ["Command", "RECIPES", "_has_specialty", "seed_recipes"]


class Command(BaseCommand):
    help = "Seed the curated OKroot recipe catalog (idempotent)."

    def handle(self, *args, **options):
        created = seed_recipes(Recipe)
        if created == 0:
            self.stdout.write("Las recetas ya fueron cargadas. Saliendo sin duplicar.")
            return
        self.stdout.write(
            self.style.SUCCESS(f"{created} recetas creadas correctamente.")
        )
