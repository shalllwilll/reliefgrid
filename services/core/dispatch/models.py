"""Core records for ReliefGrid: rescue teams, resources and assignments."""
from django.db import models


class Team(models.Model):
    """A rescue, medical, air, ground or supply unit."""

    KINDS = [("boat", "Boat"), ("medical", "Medical"), ("air", "Air"),
             ("ground", "Ground"), ("supply", "Supply")]
    STATUSES = [("available", "Available"), ("assigned", "Assigned"),
                ("enroute", "En route")]

    code = models.CharField(max_length=10, unique=True)
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=10, choices=KINDS)
    base = models.CharField(max_length=80)
    lat = models.FloatField()
    lon = models.FloatField()
    capacity = models.PositiveIntegerField(default=8)
    status = models.CharField(max_length=10, choices=STATUSES, default="available")
    ticket = models.CharField(max_length=20, blank=True, default="")

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} {self.name}"

    def as_dict(self):
        """Serialise for the JSON API."""
        return {"id": self.code, "name": self.name, "kind": self.kind, "base": self.base,
                "lat": self.lat, "lon": self.lon, "capacity": self.capacity,
                "status": self.status, "ticket": self.ticket or None}


class Resource(models.Model):
    """A stock of relief supplies."""

    code = models.CharField(max_length=10, unique=True)
    name = models.CharField(max_length=80)
    category = models.CharField(max_length=20)
    unit = models.CharField(max_length=20)
    total = models.PositiveIntegerField()
    available = models.PositiveIntegerField()

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return self.name

    def as_dict(self):
        """Serialise for the JSON API."""
        return {"id": self.code, "name": self.name, "category": self.category,
                "unit": self.unit, "total": self.total, "available": self.available}


class Assignment(models.Model):
    """A team dispatched to a request ticket from the intake service."""

    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="assignments")
    ticket = models.CharField(max_length=20)
    status = models.CharField(max_length=10, default="assigned")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created"]

    def __str__(self):
        return f"{self.team.code} -> {self.ticket} ({self.status})"
