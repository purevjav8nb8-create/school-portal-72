import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException

from services.report_data import build_report_data


class ReportDataTests(unittest.TestCase):
    def test_manager_evaluation_report_includes_assigned_unit_grades_six_through_twelve(self):
        manager = SimpleNamespace(
            app_metadata={
                "role": "manager",
                "manager_bands": ["middle"],
                "manager_unit": "БУЗАН",
            },
            email="manager@moes.edu.mn",
        )
        teachers = [
            {"unit": "БУЗАН", "first_name": "Хариуцсан", "teaching_classes": [{"grade": 7}]},
            {"unit": "НУЗАН", "first_name": "Өөр нэгж", "teaching_classes": [{"grade": 7}]},
        ]

        def rows_for_teacher(teacher, *_args):
            return [
                {"Багш": teacher["first_name"], "Нэгтгэл": 7},
                {"Багш": teacher["first_name"], "Нэгтгэл": 11},
            ]

        with (
            patch("services.report_data.get_authenticated_user", return_value=manager),
            patch("services.report_data.list_teacher_accounts", return_value=teachers) as list_teachers,
            patch("services.report_data.rows_for_teacher", side_effect=rows_for_teacher),
        ):
            report = build_report_data("Bearer token", "НИЙТ", "Үнэлгээ", "2026-12")

        list_teachers.assert_called_once_with(include_records=True, manager=manager)
        self.assertEqual(report["unit"], "НИЙТ")
        self.assertEqual(report["rows"], [
            {"Багш": "Хариуцсан", "Нэгтгэл": 7},
            {"Багш": "Хариуцсан", "Нэгтгэл": 11},
        ])

    def test_manager_cannot_export_an_unassigned_unit(self):
        manager = SimpleNamespace(
            app_metadata={
                "role": "manager",
                "manager_bands": ["middle"],
                "manager_unit": "БУЗАН",
            },
            email="manager@moes.edu.mn",
        )
        with (
            patch("services.report_data.get_authenticated_user", return_value=manager),
            patch("services.report_data.list_teacher_accounts") as list_teachers,
        ):
            with self.assertRaises(HTTPException) as raised:
                build_report_data("Bearer token", "НУЗАН", "Ирц", "2026-12")

        self.assertEqual(raised.exception.status_code, 403)
        list_teachers.assert_not_called()


if __name__ == "__main__":
    unittest.main()
