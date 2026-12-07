import os
from typing import Any

from fastapi import HTTPException

from services.report_rows import rows_for_teacher
from services.teacher_accounts import list_teacher_accounts
from services.teacher_auth import get_authenticated_user, require_teacher
from services.teacher_portal import get_my_teacher_data
from services.manager_access import manager_grades, manager_units

REPORT_CATEGORIES = {"Ирц", "Сургалт", "Үнэлгээ"}
REPORT_GRADE_BANDS = {"all", "primary", "middle", "high"}


def _teacher_is_in_manager_scope(teacher: dict[str, Any], allowed_grades: set[int]) -> bool:
	for teaching_class in teacher.get("teaching_classes", []):
		try:
			if int(teaching_class.get("grade")) in allowed_grades:
				return True
		except (TypeError, ValueError):
			continue
	return False


def build_report_data(
	authorization: str | None,
	unit: str,
	category: str,
	month: str,
	grade_band: str = "all",
	subject: str = "",
) -> dict[str, Any]:
	if category not in REPORT_CATEGORIES:
		raise HTTPException(status_code=422, detail="Тайлангийн төрөл буруу байна.")
	if grade_band not in REPORT_GRADE_BANDS:
		raise HTTPException(status_code=422, detail="Ангийн сонголт буруу байна.")
	user = get_authenticated_user(authorization)
	admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
	role = (user.app_metadata or {}).get("role")
	is_manager = role == "manager"
	is_admin = role == "admin" or (user.email or "").lower() == admin_email

	if is_manager:
		allowed_units = manager_units(user)
		allowed_grades = manager_grades(user)
		if not allowed_units:
			raise HTTPException(status_code=403, detail="Хариуцах нэгж тохируулаагүй байна.")
		selected_unit = str(unit or "НИЙТ").strip().upper()
		if selected_unit != "НИЙТ" and selected_unit not in allowed_units:
			raise HTTPException(status_code=403, detail="Энэ нэгжийн тайланг харах эрхгүй байна.")
		teachers = [
			teacher for teacher in list_teacher_accounts(include_records=True, manager=user)
			if str(teacher.get("unit", "")).strip().upper() in allowed_units
			and (selected_unit == "НИЙТ" or str(teacher.get("unit", "")).strip().upper() == selected_unit)
			and _teacher_is_in_manager_scope(teacher, allowed_grades)
		]
	elif is_admin:
		teachers = list_teacher_accounts(include_records=True)
		selected_unit = str(unit or "НИЙТ").strip().upper()
		if selected_unit != "НИЙТ":
			teachers = [
				teacher for teacher in teachers
				if str(teacher.get("unit", "")).strip().upper() == selected_unit
			]
	else:
		selected_unit = str(unit or "").strip().upper()
		teacher_user = require_teacher(authorization)
		workspace = get_my_teacher_data(teacher_user)
		profile = workspace["profile"]
		teachers = [{
			**profile,
			"daily_records": workspace.get("attendance", []),
			"training_records": workspace.get("trainings", []),
			"evaluation_records": workspace.get("evaluations", []),
		}]

	rows = []
	evaluation_grades = manager_grades(user) if is_manager and category == "Үнэлгээ" else None
	for teacher in teachers:
		teacher_rows = rows_for_teacher(teacher, category, month, grade_band, subject)
		if evaluation_grades is not None:
			teacher_rows = [
				row for row in teacher_rows
				if str(row.get("Нэгтгэл", "")).isdigit() and int(row["Нэгтгэл"]) in evaluation_grades
			]
		rows.extend(teacher_rows)
	return {
		"category": category,
		"unit": selected_unit,
		"month": month,
		"grade_band": grade_band,
		"subject": subject.strip(),
		"rows": rows,
	}
