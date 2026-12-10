from datetime import date, timedelta
from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Response
from schemas.teacher_records import ActivityCreate, AwardCreate, EvaluationCreate, ProfessionalDegreeCreate, ProgramPlanSubmit
from schemas.teachers import HomeroomClassesUpdate, TrainingCreate
from services.teacher_auth import get_authenticated_user, require_teacher
from services.teacher_portal import add_evaluation, add_my_activity, add_my_award, add_my_professional_degree, add_my_training, delete_evaluation, delete_my_program_plan, get_my_program_plan, get_my_program_plans, get_my_teacher_data, replace_my_program_plan, submit_program_plan, update_my_teaching_classes
from services.teacher_portal_common import teacher_attendance_records
from services.teacher_portal_profile import get_my_profile_summary, homeroom_evaluations
from services.teacher_portal_storage import get_portal_collection
from services.external_login_credentials import get_my_external_login_credentials
from services.school_schedule import calculate_my_monthly_overtime, get_teacher_schedule_assignments

router = APIRouter()


def _my_collection(authorization: str | None, collection: str) -> list:
    user = require_teacher(authorization)
    return get_portal_collection(str(user.id), collection) or []


@router.get("/me")
def get_my_profile(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return get_my_teacher_data(user)

@router.get("/me/profile")
def get_my_profile_only(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return get_my_profile_summary(user)

@router.get("/me/external-logins/{provider}")
def get_my_external_logins(
    provider: Literal["gmail", "mozaik", "nuudel", "medle", "moes"],
    response: Response,
    authorization: str | None = Header(default=None),
):
    user = get_authenticated_user(authorization)
    response.headers["Cache-Control"] = "no-store"
    return get_my_external_login_credentials(user, provider)

@router.get("/me/attendance")
def get_my_attendance(
    month: str | None = None,
    week_start: date | None = None,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    if month is None and week_start is None:
        return {"attendance": teacher_attendance_records(user)}
    months = set()
    if month:
        try:
            month_start = date.fromisoformat(f"{month[:7]}-01")
        except ValueError as error:
            raise HTTPException(status_code=422, detail="Сарын утга буруу байна.") from error
        months.add(month_start.strftime("%Y-%m"))
    if week_start:
        months.add(week_start.strftime("%Y-%m"))
        months.add((week_start + timedelta(days=4)).strftime("%Y-%m"))
    if not months:
        return {"attendance": teacher_attendance_records(user)}
    return {"attendance": teacher_attendance_records(user, months)}

@router.get("/me/schedule")
def get_my_schedule(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return {"teaching_schedule": get_teacher_schedule_assignments(str(user.id))}

@router.get("/me/trainings")
def list_my_trainings(authorization: str | None = Header(default=None)):
    return {"trainings": _my_collection(authorization, "trainings")}

@router.get("/me/evaluations")
def list_my_evaluations(authorization: str | None = Header(default=None)):
    return {"evaluations": _my_collection(authorization, "evaluations")}

@router.get("/me/homeroom-evaluations")
def list_my_homeroom_evaluations(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return {"homeroom_evaluations": homeroom_evaluations(user)}

@router.get("/me/activities")
def list_my_activities(authorization: str | None = Header(default=None)):
    return {"activities": _my_collection(authorization, "activities")}

@router.get("/me/awards")
def list_my_awards(authorization: str | None = Header(default=None)):
    return {"awards": _my_collection(authorization, "awards")}

@router.get("/me/professional-degrees")
def list_my_professional_degrees(authorization: str | None = Header(default=None)):
    return {"professional_degrees": _my_collection(authorization, "professional_degrees")}

@router.get("/me/schedule-overtime")
def get_my_schedule_overtime(
    month: date,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return calculate_my_monthly_overtime(user, month)

@router.get("/me/program-plan")
def get_my_program_plan_status(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return {"program_plan": get_my_program_plan(user)}

@router.get("/me/program-plans")
def get_my_program_plans_status(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    return {"program_plans": get_my_program_plans(user)}

@router.post("/me/program-plans")
def create_my_program_plan(
    submission: ProgramPlanSubmit,
    background_tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"program_plan": submit_program_plan(user, submission, background_tasks)}

@router.put("/me/program-plans/{plan_id}")
def replace_my_program_plan_file(
    plan_id: str,
    submission: ProgramPlanSubmit,
    background_tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"program_plan": replace_my_program_plan(user, plan_id, submission, background_tasks)}

@router.delete("/me/program-plans/{plan_id}")
def remove_my_program_plan_by_id(plan_id: str, authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    delete_my_program_plan(user, plan_id)
    return {"deleted": True}

@router.put("/me/homeroom-classes")
def update_my_classes(
    classes: HomeroomClassesUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"teaching_classes": update_my_teaching_classes(user, classes)}

@router.post("/me/trainings")
def create_my_training(
    training: TrainingCreate,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"training": add_my_training(user, training)}

@router.post("/me/activities")
def create_my_activity(
    activity: ActivityCreate,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"activity": add_my_activity(user, activity)}

@router.post("/me/evaluations")
def create_my_evaluation(
    evaluation: EvaluationCreate,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"evaluation": add_evaluation(user, evaluation)}

@router.delete("/me/evaluations/{evaluation_id}")
def remove_my_evaluation(
    evaluation_id: str,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    delete_evaluation(user, evaluation_id)
    return {"deleted": True}

@router.put("/me/program-plan")
def submit_my_program_plan(
    submission: ProgramPlanSubmit,
    background_tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    user = require_teacher(authorization)
    return {"program_plan": submit_program_plan(user, submission, background_tasks)}

@router.delete("/me/program-plan")
def remove_my_program_plan(authorization: str | None = Header(default=None)):
    user = require_teacher(authorization)
    delete_my_program_plan(user)
    return {"deleted": True}

@router.post("/me/awards")
def create_my_award(award: AwardCreate, authorization: str | None = Header(default=None)):
    return {"award": add_my_award(require_teacher(authorization), award)}

@router.post("/me/professional-degrees")
def create_my_professional_degree(degree: ProfessionalDegreeCreate, authorization: str | None = Header(default=None)):
    return {"degree": add_my_professional_degree(require_teacher(authorization), degree)}