import unittest
from types import SimpleNamespace
from unittest.mock import patch

from schemas.teacher_records import ProgramPlanSubmit
from services.teacher_portal_submissions import submit_program_plan


class ProgramPlanSubmissionTests(unittest.TestCase):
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
            patch("services.teacher_portal_submissions.replace_portal_collection"),
        ):
            result = submit_program_plan(user, submission)

        self.assertEqual(result["documentName"], "7-р ангийн хөтөлбөр.pdf")


if __name__ == "__main__":
    unittest.main()
