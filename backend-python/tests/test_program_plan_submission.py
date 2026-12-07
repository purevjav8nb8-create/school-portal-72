import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from schemas.teacher_records import ProgramPlanSubmit
from services.teacher_portal_submissions import delete_my_program_plan, submit_program_plan


class ProgramPlanSubmissionTests(unittest.TestCase):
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
            patch("services.teacher_portal_submissions.replace_portal_collection"),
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
            patch("services.teacher_portal_submissions.list_learning_objectives") as list_objectives,
            patch("services.teacher_portal_submissions.read_plan_text", return_value="тэгшитгэл бодох"),
            patch("services.teacher_portal_submissions.replace_portal_collection"),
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


if __name__ == "__main__":
    unittest.main()
