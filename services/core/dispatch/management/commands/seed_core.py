"""Load the demo roster of teams and resources (synthetic)."""
import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from dispatch.models import Assignment, Resource, Team

TEAMS = [
    ("T-01", "Boat Alpha", "boat", "Chengannur", 9.31, 76.6, 12),
    ("T-02", "Boat Bravo", "boat", "Kuttanad", 9.39, 76.46, 12),
    ("T-03", "Boat Charlie", "boat", "Aluva", 10.11, 76.35, 10),
    ("T-04", "Boat Delta", "boat", "Ranni", 9.38, 76.78, 8),
    ("T-05", "Fishermen Unit 1", "boat", "Paravur", 10.14, 76.23, 15),
    ("T-06", "Fishermen Unit 2", "boat", "Chalakudy", 10.3, 76.33, 15),
    ("T-07", "Medic One", "medical", "Thiruvalla", 9.38, 76.57, 4),
    ("T-08", "Medic Two", "medical", "Kottayam town", 9.59, 76.52, 4),
    ("T-09", "Navy Helo 21", "air", "Kochi", 9.94, 76.27, 6),
    ("T-10", "Ground Crew A", "ground", "Aranmula", 9.33, 76.69, 10),
    ("T-11", "Ground Crew B", "ground", "Kalady", 10.17, 76.44, 10),
    ("T-12", "Supply Run", "supply", "Thrissur town", 10.53, 76.21, 20),
]
RESOURCES = [
    ("R-1", "Rescue boats", "transport", "boats", 48, 17),
    ("R-2", "Life jackets", "safety", "units", 900, 412),
    ("R-3", "Food packets", "food", "packets", 12000, 5240),
    ("R-4", "Drinking water", "water", "litres", 40000, 13800),
    ("R-5", "Medical kits", "medical", "kits", 600, 133),
    ("R-6", "Camp capacity", "shelter", "beds", 25000, 6900),
]


class Command(BaseCommand):
    """manage.py seed_core"""

    help = "Reset the demo teams, resources and admin user."

    def handle(self, *args, **options):
        Assignment.objects.all().delete()
        Team.objects.all().delete()
        Resource.objects.all().delete()
        for code, name, kind, base, lat, lon, cap in TEAMS:
            Team.objects.create(code=code, name=name, kind=kind, base=base,
                                lat=lat, lon=lon, capacity=cap)
        for code, name, cat, unit, total, avail in RESOURCES:
            Resource.objects.create(code=code, name=name, category=cat, unit=unit,
                                    total=total, available=avail)
        user_model = get_user_model()
        password = os.environ.get("ADMIN_PASSWORD", "relief2018")
        admin = user_model.objects.filter(username="admin").first()
        if admin is None:
            user_model.objects.create_superuser("admin", "admin@reliefgrid.demo", password)
        else:
            admin.set_password(password)
            admin.save()
        self.stdout.write(self.style.SUCCESS(f"Seeded {len(TEAMS)} teams, {len(RESOURCES)} resources"))
