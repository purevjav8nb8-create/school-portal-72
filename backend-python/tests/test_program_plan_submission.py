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
    def test_curriculum_submission_builds_objective_and_both_reference_contexts(self):
        submission = ProgramPlanSubmit(
            documents=[
                {"documentUrl": "https://example.test/lesson-1.pdf", "documentName": "lesson-1.pdf"},
                {"documentUrl": "https://example.test/lesson-2.pdf", "documentName": "lesson-2.pdf"},
            ],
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
            patch(
                "services.teacher_portal_submissions.list_learning_objectives",
                return_value=[{
                    "grade": 7,
                    "subject": "Математик",
                    "objective_text": "Зорилтот чадвар",
                }],
            ),
            patch(
                "services.teacher_portal_submissions.read_plan_text",
                side_effect=["Ээлжит 1", "Ээлжит 2", "Төлөвлөгөөний текст", "Нэгжийн текст"],
            ),
        ):
            _, plan_text, context = _build_program_plan(
                SimpleNamespace(id="teacher-1"),
                submission,
                existing_plans=related_plans,
            )

        self.assertEqual(plan_text, "Ээлжит 1\n\nЭэлжит 2")
        self.assertEqual(context["objective_text"], "Зорилтот чадвар")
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

    def test_curriculum_submission_appends_an_unlimited_batch_to_existing_record(self):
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
                    "documentUrl": f"https://example.test/signed-{index}.pdf",
                    "documentName": f"previous-{index}.pdf",
                }
                for index in range(11)
            ],
            "original_documents": [
                {
                    "documentUrl": f"https://example.test/source-{index}.pdf",
                    "documentName": f"previous-{index}.pdf",
                }
                for index in range(11)
            ],
            "approved": True,
            "returned": True,
            "review_status": "approved",
        }
        user = SimpleNamespace(id="teacher-1")

        with (
            patch("services.teacher_portal_submissions.validate_teacher_class"),
            patch("services.teacher_portal_submissions.get_portal_collection", return_value=[existing_plan]),
            patch("services.teacher_portal_submissions.curriculum_alignment_enabled", return_value=False),
            patch("services.teacher_portal_submissions.curriculum_ai_enabled", return_value=False),
            patch("services.teacher_portal_submissions.read_plan_text", side_effect=lambda _url, name: name),
            patch("services.teacher_portal_submissions.upsert_portal_record") as save,
            patch("services.teacher_portal_submissions.queue_curriculum_review") as queue_review,
        ):
            result = submit_program_plan(user, submission, background_tasks=object())

        self.assertEqual(result["id"], "unit-1")
        self.assertEqual(len(result["documents"]), 12)
        self.assertEqual(result["documents"][0]["documentUrl"], "https://example.test/source-0.pdf")
        self.assertEqual(result["documents"][-1]["documentUrl"], "https://example.test/next.pdf")
        self.assertFalse(result["approved"])
        self.assertFalse(result["returned"])
        self.assertEqual(result["review_status"], "pending")
        save.assert_called_once_with(user, "program_plans", result)
        self.assertIn("previous-0.pdf", queue_review.call_args.args[5])
        self.assertIn("next.pdf", queue_review.call_args.args[5])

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
