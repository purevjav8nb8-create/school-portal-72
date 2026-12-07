import unittest
from unittest.mock import patch

from fastapi import HTTPException

from services.learning_objectives import save_learning_objective
from services.curriculum_subjects import is_supported_curriculum_subject


class CurriculumSubjectTests(unittest.TestCase):
    def test_primary_subjects_are_limited_to_primary_grades(self):
        self.assertTrue(is_supported_curriculum_subject(1, "Иргэний ёс зүйн боловсрол"))
        self.assertTrue(is_supported_curriculum_subject(5, "Дүрслэх урлаг технологи"))
        self.assertFalse(is_supported_curriculum_subject(5, "Үндэсний бичиг"))

    def test_middle_and_high_subject_lists_differ_as_requested(self):
        self.assertTrue(is_supported_curriculum_subject(6, "Дүрслэх урлаг"))
        self.assertFalse(is_supported_curriculum_subject(10, "Дүрслэх урлаг"))
        self.assertTrue(is_supported_curriculum_subject(12, "Дизайн зураг зүй, технологи"))
        self.assertFalse(is_supported_curriculum_subject(6, "Газарзүй"))

    def test_subject_normalization_handles_unicode_and_spacing(self):
        self.assertTrue(is_supported_curriculum_subject(7, "  Газар   зүй "))

    def test_saving_subject_outside_grade_catalog_is_rejected_before_file_read(self):
        with patch("services.learning_objectives.read_xlsx") as read_xlsx:
            with self.assertRaises(HTTPException) as raised:
                save_learning_objective(None, 10, "Дүрслэх урлаг", "https://example.test/file.xlsx", "file.xlsx")

        self.assertEqual(raised.exception.status_code, 422)
        read_xlsx.assert_not_called()


if __name__ == "__main__":
    unittest.main()
