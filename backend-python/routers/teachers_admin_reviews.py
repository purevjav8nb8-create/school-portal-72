from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query
from fastapi.responses import Response

from routers.teachers_learning_objectives import router as learning_objectives_router
from schemas.teacher_records import ActivityReview, ProgramPlanApprovalAssets, ProgramPlanReturn, ProgramPlanReview
from services.program_plan_approval import (
    create_approval_composite,
    get_approval_assets,
    list_manager_approval_assets,
    save_approval_assets,
)
from services.teacher_auth import require_admin, require_primary_admin
from services.teacher_records import (
    create_program_plan_approval_pdf,
    delete_program_plan,
    list_teacher_records,
    preview_program_plan_workbook,
    queue_existing_program_plan_review,
    return_program_plan,
    review_activity,
    review_program_plan,
)

router = APIRouter()
router.include_router(learning_objectives_router)


@router.get("/review")
def get_teacher_records_for_review(
    view: str = "",
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    if view not in {"", "plans", "activities", "evaluations"}:
        raise HTTPException(status_code=422, detail="Материалын харагдац буруу байна.")
    return list_teacher_records(user, plans_only=view == "plans", view=view or "all")


@router.get("/review/{user_id}/program-plans/{plan_id}/preview")
def preview_teacher_program_plan_workbook(
    user_id: str,
    plan_id: str,
    sheet: int = Query(default=0, ge=0),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=100),
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return preview_program_plan_workbook(user_id, plan_id, user, sheet, offset, limit)


@router.get("/review/program-plan/approval-assets")
def get_program_plan_approval_assets(authorization: str | None = Header(default=None)):
    user = require_admin(authorization)
    return get_approval_assets(user)


@router.get("/review/program-plan/approval-assets/managers")
def get_manager_program_plan_approval_assets(authorization: str | None = Header(default=None)):
    require_primary_admin(authorization)
    return list_manager_approval_assets()


@router.put("/review/program-plan/approval-assets")
def set_program_plan_approval_assets(
    assets: ProgramPlanApprovalAssets,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    if not assets.composite_url:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамганы тунгалаг нийлмэл зураг шаардлагатай.")
    return save_approval_assets(user, assets.signature_url, assets.stamp_url, assets.composite_url)


@router.post("/review/program-plan/approval-assets/composite")
def create_program_plan_approval_composite(
    assets: ProgramPlanApprovalAssets,
    authorization: str | None = Header(default=None),
):
    require_admin(authorization)
    content = create_approval_composite(assets.signature_url, assets.stamp_url)
    return Response(content=content, media_type="image/png")


@router.patch("/review/{user_id}/program-plan")
def set_program_plan_review(
    user_id: str,
    review: ProgramPlanReview,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return {"program_plan": review_program_plan(user_id, review, reviewer=user)}


@router.patch("/review/{user_id}/program-plans/{plan_id}")
def set_teacher_program_plan_review(
    user_id: str,
    plan_id: str,
    review: ProgramPlanReview,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return {"program_plan": review_program_plan(user_id, review, plan_id, reviewer=user)}


@router.post("/review/{user_id}/program-plans/{plan_id}/gemini-review")
def recheck_teacher_program_plan_with_gemini(
    user_id: str,
    plan_id: str,
    background_tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return queue_existing_program_plan_review(user_id, plan_id, background_tasks, reviewer=user)


@router.delete("/review/{user_id}/program-plan")
def remove_program_plan(
    user_id: str,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    delete_program_plan(user_id, reviewer=user)
    return {"deleted": True}


@router.delete("/review/{user_id}/program-plans/{plan_id}")
def remove_teacher_program_plan(
    user_id: str,
    plan_id: str,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    delete_program_plan(user_id, plan_id, reviewer=user)
    return {"deleted": True}


@router.post("/review/{user_id}/program-plan/return")
def return_teacher_program_plan(
    user_id: str,
    request: ProgramPlanReturn,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return {"program_plan": return_program_plan(user_id, reason=request.reason, reviewer=user)}


@router.post("/review/{user_id}/program-plans/{plan_id}/return")
def return_teacher_program_plan_by_id(
    user_id: str,
    plan_id: str,
    request: ProgramPlanReturn,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return {"program_plan": return_program_plan(user_id, plan_id, reason=request.reason, reviewer=user)}


@router.post("/review/{user_id}/program-plan/approved-pdf")
def get_program_plan_approval_pdf(
    user_id: str,
    authorization: str | None = Header(default=None),
):
    approver = require_admin(authorization)
    content = create_program_plan_approval_pdf(user_id, approver)
    return Response(content=content, media_type="application/pdf")


@router.post("/review/{user_id}/program-plans/{plan_id}/approved-pdf")
def get_teacher_program_plan_approval_pdf(
    user_id: str,
    plan_id: str,
    document_index: int = 0,
    authorization: str | None = Header(default=None),
):
    approver = require_admin(authorization)
    content = create_program_plan_approval_pdf(user_id, approver, plan_id, document_index)
    return Response(content=content, media_type="application/pdf")


@router.patch("/review/{user_id}/activities/{activity_id}")
def set_activity_review(
    user_id: str,
    activity_id: str,
    review: ActivityReview,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return {"activity": review_activity(user_id, activity_id, review, reviewer=user)}
