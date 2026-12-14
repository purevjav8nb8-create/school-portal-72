import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import BackgroundTasks, HTTPException
from schemas.teacher_records import ActivityReview, ProgramPlanReturn, ProgramPlanReview
from services.teacher_records import (
    list_teacher_records,
    create_program_plan_approval_pdf,
    preview_program_plan_workbook,
    queue_existing_program_plan_review,
    return_program_plan,
    review_activity,
    review_program_plan,
)
from services.teacher_portal_profile import get_my_program_plans


class ProgramPlanReviewTests(unittest.TestCase):
    def test_program_plan_workbook_preview_returns_requested_sheet_page(self):
        teacher = SimpleNamespace(id="teacher-1")
        plan = {
            "id": "plan-1",
            "documentUrl": "https://res.cloudinary.com/test/raw/upload/plan.xlsx",
            "documentName": "plan.xlsx",
            "grade": 7,
        }
        sheets = [
            {"name": "Агуулга", "rows": [["гарчиг"], ["эхний мөр"], ["дараагийн мөр"]]},
            {"name": "Төлөвлөгөө", "rows": [["хичээл"], ["математик"]]},
        ]
        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.get_portal_collection", return_value=[plan]),
            patch("services.teacher_records._require_manager_plan_access") as check_access,
            patch("services.teacher_records.read_xlsx", return_value=(sheets, "")) as read_workbook,
        ):
            result = preview_program_plan_workbook(
                "teacher-1",
                "plan-1",
                SimpleNamespace(app_metadata={"role": "manager"}),
                sheet=1,
                offset=1,
                limit=1,
            )

        self.assertEqual(result["sheet_index"], 1)
        self.assertEqual(result["rows"], [["математик"]])
        self.assertEqual(result["sheets"][0]["row_count"], 3)
        read_workbook.assert_called_once_with(
            "https://res.cloudinary.com/test/raw/upload/plan.xlsx",
            include_layout=True,
        )
        check_access.assert_called_once()

    def test_program_plan_workbook_preview_rejects_non_xlsx_documents(self):
        teacher = SimpleNamespace(id="teacher-1")
        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.get_portal_collection", return_value=[{
                "id": "plan-1",
                "documentName": "plan.pdf",
            }]),
            patch("services.teacher_records.read_xlsx") as read_workbook,
        ):
            with self.assertRaises(HTTPException) as error:
                preview_program_plan_workbook("teacher-1", "plan-1", None)

        self.assertEqual(error.exception.status_code, 422)
        read_workbook.assert_not_called()

    def test_existing_plan_can_be_queued_for_gemini_without_uploading_it_again(self):
        teacher = SimpleNamespace(id="teacher-1")
        plan = {
            "id": "plan-1",
            "documentUrl": "https://example.test/plan.pdf",
            "documentName": "plan.pdf",
            "grade": 7,
            "subject": "Математик",
        }
        background_tasks = BackgroundTasks()
        with (
            patch("services.teacher_records.curriculum_ai_enabled", return_value=True),
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.get_portal_collection", return_value=[plan]),
            patch("services.teacher_records.list_learning_objectives", return_value=[{
                "grade": 7,
                "subject": "Математик",
                "objective_text": "Тэгшитгэл бодох",
            }]),
            patch("services.teacher_records.read_plan_text", return_value="Төлөвлөгөөний текст"),
            patch("services.teacher_records.queue_curriculum_review") as queue,
        ):
            result = queue_existing_program_plan_review(
                "teacher-1",
                "plan-1",
                background_tasks,
            )

        self.assertEqual(result, {"status": "pending"})
        queue.assert_called_once_with(
            background_tasks,
            "teacher-1",
            "plan-1",
            7,
            "Математик",
            "Төлөвлөгөөний текст",
            record_type="plan",
            curriculum_type=None,
            objective_text="Тэгшитгэл бодох",
            reference_materials=[],
            missing_materials=[],
        )

    def test_existing_lesson_recheck_uses_its_plan_and_unit_context(self):
        teacher = SimpleNamespace(id="teacher-1")
        plans = [
            {
                "id": "lesson-1",
                "record_type": "curriculum",
                "curriculum_type": "lesson",
                "curriculum_name": "1-р хичээл",
                "unit_plan_id": "unit-1",
                "grade": 7,
                "subject": "Математик",
                "documentUrl": "https://example.test/lesson.pdf",
                "documentName": "lesson.pdf",
            },
            {
                "id": "plan-1",
                "record_type": "plan",
                "grade": 7,
                "subject": "Математик",
                "documentUrl": "https://example.test/plan.pdf",
                "documentName": "plan.pdf",
            },
            {
                "id": "unit-1",
                "record_type": "curriculum",
                "curriculum_type": "unit",
                "grade": 7,
                "subject": "Математик",
                "documentUrl": "https://example.test/unit.pdf",
                "documentName": "unit.pdf",
            },
        ]
        background_tasks = BackgroundTasks()
        with (
            patch("services.teacher_records.curriculum_ai_enabled", return_value=True),
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.get_portal_collection", return_value=plans),
            patch(
                "services.teacher_records.list_learning_objectives",
                return_value=[{
                    "grade": 7,
                    "subject": "Математик",
                    "objective_text": "Зорилтот чадвар",
                }],
            ),
            patch(
                "services.teacher_records.read_plan_text",
                side_effect=["Ээлжит текст", "Төлөвлөгөөний текст", "Нэгжийн текст"],
            ),
            patch("services.teacher_records.queue_curriculum_review") as queue,
        ):
            queue_existing_program_plan_review("teacher-1", "lesson-1", background_tasks)

        queue.assert_called_once_with(
            background_tasks,
            "teacher-1",
            "lesson-1",
            7,
            "Математик",
            "Ээлжит текст",
            record_type="curriculum",
            curriculum_type="lesson",
            objective_text="Зорилтот чадвар",
            reference_materials=[
                {"label": "Төлөвлөгөө", "text": "Төлөвлөгөөний текст"},
                {"label": "Нэгж хөтөлбөр", "text": "Нэгжийн текст"},
            ],
            missing_materials=[],
        )

    def test_return_requires_a_reason_and_saves_it_on_the_plan(self):
        with self.assertRaises(ValueError):
            ProgramPlanReturn(reason="   ")

        teacher = SimpleNamespace(id="teacher-1")
        plans = [{"id": "plan-1", "approved": False}]
        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.get_portal_collection", return_value=plans),
            patch("services.teacher_records.upsert_portal_record", side_effect=lambda user, key, value: value) as save,
        ):
            result = return_program_plan(
                "teacher-1",
                "plan-1",
                reason="  Хуудас дутуу байна.  ",
            )

        self.assertEqual(result["return_reason"], "Хуудас дутуу байна.")
        self.assertEqual(result["review_status"], "returned")
        self.assertTrue(result["returned"])
        save.assert_called_once_with(teacher, "program_plans", plans[0])

    def test_manager_review_marks_alignment_disabled_without_loading_objectives(self):
        teacher = {
            "auth_id": "teacher-1",
            "email": "teacher@example.com",
            "first_name": "Багш",
            "last_name": "Нэг",
            "unit": "БУЗАН",
            "subject": "Математик",
            "program_plans": [{
                "id": "plan-1",
                "grade": 7,
                "subject": "Математик",
                "plan_text": "тэгшитгэл бодох",
            }],
        }
        with (
            patch("services.teacher_records.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_records.list_learning_objectives") as list_objectives,
            patch("services.teacher_records.mock_data_enabled", return_value=True),
            patch("services.teacher_records.load_mock_school_data", return_value={"teachers": [teacher]}),
        ):
            records = list_teacher_records()

        plan = records[0]["program_plans"][0]
        self.assertEqual(plan["alignment_status"], "disabled")
        self.assertNotIn("plan_text", plan)
        list_objectives.assert_not_called()

    def test_teacher_plan_list_marks_alignment_disabled_without_loading_objectives(self):
        user = SimpleNamespace(id="teacher-1")
        plan = {"id": "plan-1", "grade": 7, "subject": "Математик", "plan_text": "тэгшитгэл бодох"}
        with (
            patch("services.teacher_portal_profile.get_portal_collection", return_value=[plan]),
            patch("services.teacher_portal_profile.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_profile.list_learning_objectives") as list_objectives,
        ):
            result = get_my_program_plans(user)

        self.assertEqual(result[0]["alignment_status"], "disabled")
        self.assertNotIn("plan_text", result[0])
        list_objectives.assert_not_called()

    def test_approving_xlsx_keeps_original_document_url(self):
        plan = {
            "id": "plan-1",
            "documentUrl": "https://res.cloudinary.com/test/raw/upload/plan.xlsx",
            "documentName": "plan.xlsx",
            "approved": False,
        }
        plans = [plan]
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_records._get_teacher", return_value=user),
            patch("services.teacher_records.get_portal_collection", return_value=plans),
            patch("services.teacher_records.upsert_portal_record") as replace,
        ):
            result = review_program_plan("teacher-1", ProgramPlanReview(approved=True), "plan-1")

        self.assertEqual(result["documentUrl"], plan["documentUrl"])
        self.assertTrue(result["approved"])
        replace.assert_called_once_with(user, "program_plans", plan)

    def test_approval_keeps_original_pdf_urls_for_future_review(self):
        source_document = {
            "documentUrl": "https://example.test/source.pdf",
            "documentName": "plan.pdf",
        }
        plan = {
            "id": "plan-1",
            "documents": [source_document],
            "documentUrl": source_document["documentUrl"],
            "documentName": source_document["documentName"],
            "approved": False,
        }
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_records._get_teacher", return_value=user),
            patch("services.teacher_records.get_portal_collection", return_value=[plan]),
            patch("services.teacher_records.upsert_portal_record", side_effect=lambda _user, _key, value: value),
        ):
            result = review_program_plan(
                "teacher-1",
                ProgramPlanReview(
                    approved=True,
                    signed_document_urls=["https://example.test/signed.pdf"],
                ),
                "plan-1",
            )

        self.assertEqual(result["documents"][0]["documentUrl"], "https://example.test/signed.pdf")
        self.assertEqual(result["original_documents"], [source_document])

    def test_review_accepts_more_than_ten_total_signed_documents(self):
        documents = [
            {
                "documentUrl": f"https://example.test/source-{index}.pdf",
                "documentName": f"plan-{index}.pdf",
            }
            for index in range(11)
        ]
        plan = {"id": "plan-1", "documents": documents}
        user = SimpleNamespace(id="teacher-1")
        signed_urls = [f"https://example.test/signed-{index}.pdf" for index in range(11)]

        with (
            patch("services.teacher_records._get_teacher", return_value=user),
            patch("services.teacher_records.get_portal_collection", return_value=[plan]),
            patch("services.teacher_records.upsert_portal_record", side_effect=lambda _user, _key, value: value),
        ):
            result = review_program_plan(
                "teacher-1",
                ProgramPlanReview(approved=True, signed_document_urls=signed_urls),
                "plan-1",
            )

        self.assertEqual(len(result["documents"]), 11)
        self.assertEqual(result["documents"][-1]["documentUrl"], signed_urls[-1])

    def test_reapproval_uses_original_pdf_instead_of_signed_copy(self):
        user = SimpleNamespace(id="teacher-1")
        plan = {
            "id": "plan-1",
            "documents": [{
                "documentUrl": "https://example.test/signed.pdf",
                "documentName": "plan.pdf",
            }],
            "original_documents": [{
                "documentUrl": "https://example.test/source.pdf",
                "documentName": "plan.pdf",
            }],
        }
        with (
            patch("services.teacher_records._get_teacher", return_value=user),
            patch("services.teacher_records.get_portal_collection", return_value=[plan]),
            patch("services.teacher_records.get_approval_assets", return_value={
                "signature_url": "signature",
                "stamp_url": "stamp",
                "composite_url": "composite",
            }),
            patch("services.teacher_records.create_approved_pdf", return_value=b"signed") as create_pdf,
        ):
            result = create_program_plan_approval_pdf("teacher-1", None, "plan-1")

        self.assertEqual(result, b"signed")
        create_pdf.assert_called_once_with("https://example.test/source.pdf", "composite")

    def test_manager_plan_list_loads_only_scoped_teacher_plans_and_grades(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        profiles = [
            {"user_id": "primary-teacher", "role": "teacher", "unit": "БАЗАН"},
            {"user_id": "secondary-teacher", "role": "teacher", "unit": "БУЗАН"},
        ]
        portal_data = {
            "secondary-teacher": {
                "program_plans": [
                    {"id": "plan-6", "grade": 6, "subject": "Математик"},
                    {"id": "plan-9", "grade": 9, "subject": "Математик"},
                    {"id": "plan-10", "grade": 10, "subject": "Математик"},
                ],
            },
        }

        with (
            patch("services.teacher_records.mock_data_enabled", return_value=False),
            patch("services.teacher_records.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_records.list_teacher_profiles", return_value=profiles),
            patch("services.teacher_records.list_teacher_portal_data_by_id", return_value=portal_data) as load_portal,
            patch("services.teacher_records.list_curriculum_reviews", return_value={}),
        ):
            result = list_teacher_records(manager, plans_only=True)

        load_portal.assert_called_once_with(
            collections=("program_plans",),
            teacher_ids={"secondary-teacher"},
        )
        self.assertEqual([plan["grade"] for plan in result[0]["program_plans"]], [6, 9])
        self.assertEqual(result[0]["activities"], [])

    def test_manager_review_summary_loads_records_for_scoped_teachers(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        profiles = [
            {"user_id": "primary-teacher", "role": "teacher", "unit": "БАЗАН"},
            {"user_id": "secondary-teacher", "role": "teacher", "unit": "БУЗАН"},
        ]
        portal_data = {
            "secondary-teacher": {
                "program_plans": [{"id": "plan-6", "grade": 6, "subject": "Математик"}],
                "activities": [{"id": "activity-1"}],
                "evaluations": [
                    {"id": "primary-evaluation", "grade": 5},
                    {"id": "middle-evaluation", "grade": 6},
                    {"id": "high-evaluation", "grade": 12},
                ],
            },
        }

        with (
            patch("services.teacher_records.mock_data_enabled", return_value=False),
            patch("services.teacher_records.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_records.list_teacher_profiles", return_value=profiles),
            patch("services.teacher_records.list_teacher_portal_data_by_id", return_value=portal_data) as load_portal,
            patch("services.teacher_records.list_curriculum_reviews", return_value={}),
        ):
            result = list_teacher_records(manager)

        load_portal.assert_called_once_with(
            collections=(
                "program_plans",
                "trainings",
                "evaluations",
                "activities",
                "awards",
                "professional_degrees",
                "teaching_classes",
            ),
            teacher_ids={"secondary-teacher"},
        )
        self.assertEqual([record["user_id"] for record in result], ["secondary-teacher"])
        self.assertEqual(result[0]["activities"], [{"id": "activity-1"}])
        self.assertEqual(
            [evaluation["id"] for evaluation in result[0]["evaluations"]],
            ["middle-evaluation", "high-evaluation"],
        )

    def test_activity_view_loads_only_activities_for_the_managers_unit(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        profiles = [
            {"user_id": "primary-teacher", "role": "teacher", "unit": "БАЗАН"},
            {"user_id": "secondary-teacher", "role": "teacher", "unit": "БУЗАН"},
        ]
        portal_data = {
            "secondary-teacher": {
                "activities": [{"id": "activity-1"}],
                "evaluations": [{"id": "evaluation-1", "grade": 6}],
            },
        }

        with (
            patch("services.teacher_records.mock_data_enabled", return_value=False),
            patch("services.teacher_records.list_teacher_profiles", return_value=profiles),
            patch("services.teacher_records.list_teacher_portal_data_by_id", return_value=portal_data) as load_portal,
            patch("services.teacher_records.list_curriculum_reviews") as load_reviews,
        ):
            result = list_teacher_records(manager, view="activities")

        load_portal.assert_called_once_with(
            collections=("activities",),
            teacher_ids={"secondary-teacher"},
        )
        load_reviews.assert_not_called()
        self.assertEqual([record["user_id"] for record in result], ["secondary-teacher"])
        self.assertEqual(result[0]["activities"], [{"id": "activity-1"}])
        self.assertEqual(result[0]["evaluations"], [])

    def test_manager_cannot_review_plan_outside_assigned_grade_band(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        teacher = SimpleNamespace(id="teacher-1", email="teacher@moes.edu.mn", unit="БУЗАН")
        plans = [{"id": "plan-10", "grade": 10, "approved": False}]

        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.mock_data_enabled", return_value=True),
            patch("services.teacher_records.get_portal_collection", return_value=plans),
            patch("services.teacher_records.upsert_portal_record") as save,
        ):
            with self.assertRaises(HTTPException) as raised:
                review_program_plan(
                    "teacher-1",
                    ProgramPlanReview(approved=True),
                    "plan-10",
                    reviewer=manager,
                )

        self.assertEqual(raised.exception.status_code, 403)
        save.assert_not_called()

    def test_manager_cannot_review_plan_from_unassigned_teacher_unit(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        teacher = SimpleNamespace(id="teacher-1", email="teacher@moes.edu.mn")
        plans = [{"id": "plan-7", "grade": 7, "approved": False}]

        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.mock_data_enabled", return_value=False),
            patch(
                "services.teacher_records.list_teacher_profiles",
                return_value=[{"user_id": "teacher-1", "unit": "БАЗАН"}],
            ),
            patch("services.teacher_records.get_portal_collection", return_value=plans),
            patch("services.teacher_records.upsert_portal_record") as save,
        ):
            with self.assertRaises(HTTPException) as raised:
                review_program_plan(
                    "teacher-1",
                    ProgramPlanReview(approved=True),
                    "plan-7",
                    reviewer=manager,
                )

        self.assertEqual(raised.exception.status_code, 403)
        save.assert_not_called()

    def test_manager_cannot_review_activity_from_unassigned_teacher_unit(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"})
        teacher = SimpleNamespace(id="teacher-1", email="teacher@moes.edu.mn")

        with (
            patch("services.teacher_records._get_teacher", return_value=teacher),
            patch("services.teacher_records.mock_data_enabled", return_value=False),
            patch(
                "services.teacher_records.list_teacher_profiles",
                return_value=[{"user_id": "teacher-1", "unit": "НУЗАН"}],
            ),
            patch("services.teacher_records.get_portal_collection") as get_activities,
            patch("services.teacher_records.upsert_portal_record") as save,
        ):
            with self.assertRaises(HTTPException) as raised:
                review_activity(
                    "teacher-1",
                    "activity-1",
                    ActivityReview(status="approved"),
                    reviewer=manager,
                )

        self.assertEqual(raised.exception.status_code, 403)
        get_activities.assert_not_called()
        save.assert_not_called()


if __name__ == "__main__":
    unittest.main()
