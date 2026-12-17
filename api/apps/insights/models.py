from django.conf import settings
from django.db import models


class WaterLog(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="water_logs",
    )
    date = models.DateField()
    glasses = models.PositiveSmallIntegerField(default=0)

    class Meta:
        unique_together = ["user", "date"]
        ordering = ["-date"]
        verbose_name = "Water log"
        verbose_name_plural = "Water logs"

    def __str__(self):
        return f"{self.user.email} — {self.date}: {self.glasses} vasos"

    @property
    def goal_reached(self) -> bool:
        return self.glasses >= 8

    @property
    def percentage(self) -> int:
        return min(round((self.glasses / 8) * 100), 100)
