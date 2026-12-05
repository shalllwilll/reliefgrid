"""Small JSON API consumed by the intake service and the dashboard."""
import json

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import Assignment, Resource, Team


def health(_request):
    """Liveness probe."""
    return JsonResponse({"status": "ok", "service": "core", "teams": Team.objects.count()})


def teams(_request):
    """List every team."""
    return JsonResponse({"teams": [t.as_dict() for t in Team.objects.all()]})


def resources(_request):
    """List every resource stock."""
    return JsonResponse({"resources": [r.as_dict() for r in Resource.objects.all()]})


@csrf_exempt
@require_http_methods(["GET", "POST"])
def assignments(request):
    """GET the dispatch log, or POST {team, ticket, status} to record a change."""
    if request.method == "GET":
        log = [{"team": a.team.code, "ticket": a.ticket, "status": a.status,
                "created": a.created.isoformat()} for a in Assignment.objects.all()[:100]]
        return JsonResponse({"assignments": log})
    try:
        body = json.loads(request.body or b"{}")
        team = Team.objects.get(code=body["team"])
    except (KeyError, ValueError, Team.DoesNotExist):
        return JsonResponse({"error": "Expected a known team code and a ticket."}, status=400)
    status = body.get("status", "assigned")
    Assignment.objects.update_or_create(team=team, ticket=body.get("ticket", ""),
                                        defaults={"status": status})
    team.status = "available" if status == "rescued" else status
    team.ticket = "" if status == "rescued" else body.get("ticket", "")
    team.save(update_fields=["status", "ticket"])
    return JsonResponse({"team": team.as_dict()}, status=201)
