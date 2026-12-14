import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from schemas.teacher_records import ProgramPlanSubmit
from services.teacher_portal_submissions import (
    _build_program_plan,
    delete_my_program_plan,
    replace_my_program_plan,
    submit_program_plan,
)


class ProgramPlanSubmissionTests(unittest.TestCase):
    def test_curriculum_submission_builds_own_reference_context_without_uploaded_objectives(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://example.test/lesson-1.pdf",
            documentName="lesson-1.pdf",
            record_type="curriculum",
            curriculum_type="lesson",
            curriculum_name="1-р хичээл",
            unit_plan_id="unit-1",
            grade=7,
            subject="Математик",
        )
        related_plans = [
            {
                "id": "plan-1",
                "record_type": "plan",
                "grade": 7,
                "subject": "Математик",
                "documents": [{"documentUrl": "https://example.test/plan.pdf", "documentName": "plan.pdf"}],
            },
            {
                "id": "unit-1",
                "record_type": "curriculum",
                "curriculum_type": "unit",
                "curriculum_name": "1-р нэгж",
                "grade": 7,
                "subject": "Математик",
                "documents": [{"documentUrl": "https://example.test/unit.pdf", "documentName": "unit.pdf"}],
            },
            {
                "id": "other-grade",
                "record_type": "plan",
                "grade": 8,
                "subject": "Математик",
                "documentUrl": "https://example.test/other.pdf",
                "documentName": "other.pdf",
            },
        ]
        with (
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.curriculum_ai_enabled", return_value=True),
            patch("services.teacher_portal_submissions.list_learning_objectives") as list_objectives,
            patch(
                "services.teacher_portal_submissions.read_plan_text",
                side_effect=["Ээлжит", "Төлөвлөгөөний текст", "Нэгжийн текст"],
            ),
        ):
            _, plan_text, context = _build_program_plan(
                SimpleNamespace(id="teacher-1"),
                submission,
                existing_plans=related_plans,
            )

        self.assertEqual(plan_text, "Ээлжит")
        list_objectives.assert_not_called()
        self.assertNotIn("objective_text", context)
        self.assertEqual(
            context["reference_materials"],
            [
                {"label": "Төлөвлөгөө", "text": "Төлөвлөгөөний текст"},
                {"label": "Нэгж хөтөлбөр", "text": "Нэгжийн текст"},
            ],
        )
        self.assertEqual(context["missing_materials"], [])

    def test_plan_accepts_one_pdf_but_curriculum_requires_a_subtype(self):
        with self.assertRaises(ValueError):
            ProgramPlanSubmit(
                documents=[
                    {"documentUrl": "https://example.test/a.pdf", "documentName": "a.pdf"},
                    {"documentUrl": "https://example.test/b.pdf", "documentName": "b.pdf"},
                ],
                grade=7,
                subject="Математик",
            )

        with self.assertRaises(ValueError):
            ProgramPlanSubmit(
                documents=[
                    {"documentUrl": "https://example.test/unit-1.pdf", "documentName": "unit-1.pdf"},
                    {"documentUrl": "https://example.test/unit-2.pdf", "documentName": "unit-2.pdf"},
                ],
                record_type="curriculum",
                curriculum_type="unit",
                curriculum_name="Нэгж",
                grade=7,
                subject="Математик",
            )

        with self.assertRaises(ValueError):
            ProgramPlanSubmit(
                documentUrl="https://example.test/unit.pdf",
                documentName="unit.pdf",
                record_type="curriculum",
                grade=7,
                subject="Математик",
            )

    def test_lesson_program_requires_a_parent_unit(self):
        with self.assertRaises(ValueError):
            ProgramPlanSubmit(
                documentUrl="https://example.test/lesson.pdf",
                documentName="lesson.pdf",
                record_type="curriculum",
                curriculum_type="lesson",
                curriculum_name="1-р хичээл",
                grade=7,
                subject="Математик",
            )

    def test_lesson_upload_rejects_a_unit_from_another_grade(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://example.test/lesson.pdf",
            documentName="lesson.pdf",
            record_type="curriculum",
            curriculum_type="lesson",
            curriculum_name="1-р хичээл",
            unit_plan_id="unit-8",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch(
                "services.teacher_portal_submissions.get_portal_collection",
                return_value=[{
                    "id": "unit-8",
                    "record_type": "curriculum",
                    "curriculum_type": "unit",
                    "curriculum_name": "8-р ангийн нэгж",
                    "grade": 8,
                    "subject": "Математик",
                }],
            ),
        ):
            with self.assertRaises(HTTPException) as raised:
                submit_program_plan(user, submission)

        self.assertEqual(raised.exception.status_code, 422)

    def test_curriculum_submission_rejects_duplicate_unit(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://example.test/next.pdf",
            documentName="next.pdf",
            record_type="curriculum",
            curriculum_type="unit",
            curriculum_name="1-р нэгж",
            grade=7,
            subject="Математик",
        )
        existing_plan = {
            "id": "unit-1",
            "record_type": "curriculum",
            "curriculum_type": "unit",
            "curriculum_name": "1-р нэгж",
            "grade": 7,
            "subject": "Математик",
            "documents": [
                {
                    "documentUrl": "https://example.test/unit.pdf",
                    "documentName": "unit.pdf",
                }
            ],
            "approved": True,
            "returned": True,
            "review_status": "approved",
        }
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=[existing_plan]),
        ):
            with self.assertRaises(HTTPException) as raised:
                submit_program_plan(user, submission)

        self.assertEqual(raised.exception.status_code, 409)

    def test_multiple_single_file_lessons_can_be_saved_under_one_unit(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://example.test/lesson-2.pdf",
            documentName="lesson-2.pdf",
            record_type="curriculum",
            curriculum_type="lesson",
            curriculum_name="lesson-2",
            unit_plan_id="unit-1",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")
        existing_plans = [
            {
                "id": "unit-1",
                "record_type": "curriculum",
                "curriculum_type": "unit",
                "curriculum_name": "1-р нэгж",
                "grade": 7,
                "subject": "Математик",
            },
            {
                "id": "lesson-1",
                "record_type": "curriculum",
                "curriculum_type": "lesson",
                "curriculum_name": "lesson-1",
                "unit_plan_id": "unit-1",
                "grade": 7,
                "subject": "Математик",
            },
        ]

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=existing_plans),
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.curriculum_ai_enabled", return_value=False),
            patch("services.teacher_portal_submissions.read_plan_text", return_value="Ээлжит хичээлийн текст"),
            patch("services.teacher_portal_submissions.assess_plan_alignment", return_value={"alignment_status": "disabled"}),
            patch("services.teacher_portal_submissions.upsert_portal_record") as save,
        ):
            result = submit_program_plan(user, submission)

        self.assertNotEqual(result["id"], "lesson-1")
        self.assertEqual(result["unit_plan_id"], "unit-1")
        self.assertEqual(result["documents"], [{
            "documentUrl": "https://example.test/lesson-2.pdf",
            "documentName": "lesson-2.pdf",
        }])
        save.assert_called_once_with(user, "program_plans", result)

    def test_plan_delete_uses_idempotent_targeted_storage_operation(self):
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.mock_data_enabled", return_value=False),
            patch("services.teacher_portal_submissions.get_portal_collection") as get_collection,
            patch("services.teacher_portal_submissions.delete_program_plan") as delete_plan,
        ):
            delete_my_program_plan(user, "plan-1")

        get_collection.assert_not_called()
        delete_plan.assert_called_once_with(user, "plan-1")

    def test_keeps_uploaded_document_name(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://res.cloudinary.com/test/image/upload/plan.pdf",
            documentName="7-р ангийн хөтөлбөр.pdf",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=[]),
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=True),
            patch("services.teacher_portal_submissions.list_learning_objectives", return_value=[]),
            patch("services.teacher_portal_submissions.read_plan_text", return_value="тэгшитгэл бодох"),
            patch("services.teacher_portal_submissions.upsert_portal_record"),
        ):
            result = submit_program_plan(user, submission)

        self.assertEqual(result["documentName"], "7-р ангийн хөтөлбөр.pdf")
        self.assertEqual(result["alignment_status"], "no_objectives")

    def test_plan_gemini_context_ignores_uploaded_objectives_and_own_plan_references(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://example.test/plan.pdf",
            documentName="plan.pdf",
            grade=7,
            subject="Математик",
        )

        with (
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.curriculum_ai_enabled", return_value=True),
            patch("services.teacher_portal_submissions.list_learning_objectives") as list_objectives,
            patch("services.teacher_portal_submissions.read_plan_text", return_value="Төлөвлөгөөний текст"),
        ):
            _, _, context = _build_program_plan(SimpleNamespace(id="teacher-1"), submission)

        list_objectives.assert_not_called()
        self.assertNotIn("objective_text", context)
        self.assertEqual(context["reference_materials"], [])
        self.assertEqual(context["missing_materials"], [])

    def test_alignment_can_be_disabled_without_blocking_plan_submission(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://res.cloudinary.com/test/image/upload/plan.pdf",
            documentName="plan.pdf",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=[]),
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.curriculum_ai_enabled", return_value=False),
            patch("services.teacher_portal_submissions.list_learning_objectives") as list_objectives,
            patch("services.teacher_portal_submissions.read_plan_text", return_value="тэгшитгэл бодох"),
            patch("services.teacher_portal_submissions.upsert_portal_record"),
        ):
            result = submit_program_plan(user, submission)

        self.assertEqual(result["alignment_status"], "disabled")
        self.assertNotIn("plan_text", result)
        list_objectives.assert_not_called()

    def test_rejects_duplicate_grade_and_subject_plan(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://res.cloudinary.com/test/image/upload/plan.pdf",
            documentName="plan.pdf",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch(
                "services.teacher_portal_submissions.get_portal_collection",
                return_value=[{"grade": 7, "subject": "математик"}],
            ),
            patch("services.teacher_portal_submissions.list_learning_objectives"),
        ):
            with self.assertRaises(HTTPException) as raised:
                submit_program_plan(user, submission)

        self.assertEqual(raised.exception.status_code, 409)

    def test_replacing_plan_updates_existing_id_and_resets_review(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://res.cloudinary.com/test/image/upload/updated.pdf",
            documentName="updated.pdf",
            grade=7,
            subject="Математик",
            note="Засварласан",
        )
        user = SimpleNamespace(id="teacher-1")
        existing = {"id": "plan-1", "grade": 7, "subject": "Математик"}

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=[existing]),
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.read_plan_text", return_value="шинэ төлөвлөгөө"),
            patch("services.teacher_portal_submissions.assess_plan_alignment", return_value={"alignment_status": "disabled"}),
            patch("services.teacher_portal_submissions.upsert_portal_record") as save,
            patch("services.teacher_portal_submissions.queue_curriculum_review") as queue_review,
        ):
            result = replace_my_program_plan(user, "plan-1", submission, background_tasks=object())

        self.assertEqual(result["id"], "plan-1")
        self.assertEqual(result["documentUrl"], submission.documentUrl)
        self.assertFalse(result["approved"])
        self.assertFalse(result["returned"])
        self.assertEqual(result["review_status"], "pending")
        save.assert_called_once_with(user, "program_plans", result)
        queue_review.assert_called_once()

    def test_replacing_missing_plan_fails(self):
        submission = ProgramPlanSubmit(
            documentUrl="https://res.cloudinary.com/test/image/upload/updated.pdf",
            documentName="updated.pdf",
            grade=7,
            subject="Математик",
        )
        user = SimpleNamespace(id="teacher-1")

        with patch("services.teacher_portal_submissions.get_portal_collection", return_value=[]):
            with self.assertRaises(HTTPException) as raised:
                replace_my_program_plan(user, "missing-plan", submission)

        self.assertEqual(raised.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
