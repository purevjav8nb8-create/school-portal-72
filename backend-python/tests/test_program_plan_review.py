import unittest
from types import SimpleNamespace
from unittest.mock import patch

from schemas.teacher_records import ProgramPlanReview
from services.teacher_records import list_teacher_records, review_program_plan
from services.teacher_portal_profile import get_my_program_plans


class ProgramPlanReviewTests(unittest.TestCase):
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
            patch("services.teacher_records.replace_portal_collection") as replace,
        ):
            result = review_program_plan("teacher-1", ProgramPlanReview(approved=True), "plan-1")

        self.assertEqual(result["documentUrl"], plan["documentUrl"])
        self.assertTrue(result["approved"])
        replace.assert_called_once_with(user, "program_plans", plans)


if __name__ == "__main__":
    unittest.main()
