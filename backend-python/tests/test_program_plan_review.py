import unittest
from types import SimpleNamespace
from unittest.mock import patch

from schemas.teacher_records import ProgramPlanReview
from services.teacher_records import review_program_plan


class ProgramPlanReviewTests(unittest.TestCase):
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
            patch("services.teacher_records.replace_portal_collection") as replace,
        ):
            result = review_program_plan("teacher-1", ProgramPlanReview(approved=True), "plan-1")

        self.assertEqual(result["documentUrl"], plan["documentUrl"])
        self.assertTrue(result["approved"])
        replace.assert_called_once_with(user, "program_plans", plans)


if __name__ == "__main__":
    unittest.main()
