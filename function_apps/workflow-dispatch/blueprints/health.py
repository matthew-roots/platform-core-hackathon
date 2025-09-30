import json

import azure.functions as func

health_bp = func.Blueprint()


@health_bp.route("health", methods=["GET"], auth_level=func.AuthLevel.ANONYMOUS)
async def health(req: func.HttpRequest) -> func.HttpResponse:
    return json.dumps(
        dict(
            status="I'm still alive!",
            message="You just keep on trying 'till you run out of cake.",
        )
    )
