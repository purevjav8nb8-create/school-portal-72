from io import BytesIO
from unittest.mock import Mock, patch
from types import SimpleNamespace
from fastapi import HTTPException
from openpyxl import load_workbook
from _school_schedule_test_helpers import SchoolScheduleTestBase
from schemas.teachers import AcademicTerm, AcademicYearUpdate
from services.school_schedule_common import _lessons_for_term
from services.school_schedule_year import delete_academic_year
from services.school_schedule_template import create_schedule_template
from services.school_schedule_export import create_saved_schedule_export
from services.school_schedule_import import get_schedule_status

class SchoolScheduleYearTests(SchoolScheduleTestBase):
    def test_legacy_schedule_belongs_to_second_term_only(self):
        terms = [
            {"id": "term-1", "start_date": "2026-09-01", "end_date": "2026-10-30"},
            {"id": "term-2", "start_date": "2026-11-09", "end_date": "2026-12-25"},
        ]
        lessons = [{"subject": "Математик", "teacher_id": "teacher-1"}]

        first, first_source = _lessons_for_term(lessons, terms, 0)
        second, second_source = _lessons_for_term(lessons, terms, 1)

        self.assertEqual(first, [])
        self.assertIsNone(first_source)
        self.assertEqual(second, lessons)
        self.assertEqual(second_source, "term-2")

    def test_delete_academic_year_removes_selected_year(self):
        table = Mock()
        table.select.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[
            {"academic_year": "2027-2028", "start_date": "2027-09-01", "end_date": "2028-06-30", "terms": []},
        ])
        table.delete.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[])
        client = Mock()
        client.table.return_value = table

        with patch("services.school_schedule_common.supabase", client):
            delete_academic_year("2027-2028")

        table.delete.return_value.eq.assert_called_once_with("academic_year", "2027-2028")

    def test_delete_academic_year_returns_not_found_without_deleting(self):
        table = Mock()
        table.select.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[])
        client = Mock()
        client.table.return_value = table

        with patch("services.school_schedule_common.supabase", client):
            with self.assertRaises(HTTPException) as raised:
                delete_academic_year("2027-2028")

        self.assertEqual(raised.exception.status_code, 404)
        table.delete.assert_not_called()

    def test_schedule_template_has_expected_import_columns(self):
        workbook = load_workbook(BytesIO(create_schedule_template()), data_only=True)
        sheet = workbook["Хуваарь"]

        self.assertIsNone(sheet["A3"].value)
        self.assertEqual(
            [sheet["B5"].value, sheet["C5"].value, sheet["D5"].value, sheet["G5"].value],
            ["№", "Мэргэжил", "Багш нарын нэр", "Даасан анги"],
        )
        self.assertEqual(sheet["H5"].value, "Даваа")
        self.assertEqual(sheet["V5"].value, "Мягмар")
        self.assertEqual(sheet["H6"].value, "I ээлж")
        self.assertEqual(sheet["O6"].value, "II ээлж")
        self.assertEqual(
            [sheet.cell(7, column).value for column in range(8, 22)],
            [1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7],
        )
        self.assertIn("Заавар", workbook.sheetnames)

    def test_schedule_template_is_labeled_for_the_selected_academic_year(self):
        workbook = load_workbook(BytesIO(create_schedule_template("2026-2027")), data_only=True)

        self.assertEqual(workbook["Хуваарь"]["A3"].value, "Хичээлийн жил: 2026-2027")

    def test_saved_schedule_export_matches_the_upload_template_format(self):
        table = Mock()
        table.select.return_value.eq.return_value.execute.side_effect = [
            SimpleNamespace(data=[{
                "academic_year": "2026-2027",
                "start_date": "2026-09-01",
                "end_date": "2027-06-30",
                "terms": [{
                    "id": "term-2",
                    "name": "II улирал",
                    "start_date": "2026-11-09",
                    "end_date": "2026-12-25",
                }],
            }]),
            SimpleNamespace(data=[{
                "lessons": [{
                    "term_id": "term-2",
                    "teacher_id": "teacher-1",
                    "grade": 7,
                    "section": "А",
                    "subject": "Математик",
                    "weekday": 2,
                    "week_type": "all",
                    "lesson_number": 8,
                }, {
                    "term_id": "term-2",
                    "teacher_id": "teacher-1",
                    "grade": 7,
                    "section": "Б",
                    "subject": "Математик",
                    "weekday": 2,
                    "week_type": "all",
                    "lesson_number": 8,
                }],
            }]),
        ]
        table.select.return_value.eq.return_value = table.select.return_value.eq.return_value
        client = Mock()
        client.table.return_value = table
        profiles = [{
            "user_id": "teacher-1",
            "email": "teacher1@moes.edu.mn",
            "role": "teacher",
        }]

        with (
            patch("services.school_schedule_common._client", return_value=client),
            patch("services.school_schedule_export._client", return_value=client),
            patch("services.school_schedule_export.list_teacher_profiles", return_value=profiles),
        ):
            workbook = load_workbook(
                BytesIO(create_saved_schedule_export("2026-2027", "term-2")),
                data_only=True,
            )

        sheet = workbook["Хуваарь"]
        self.assertEqual(
            [sheet["B5"].value, sheet["C5"].value, sheet["D5"].value, sheet["G5"].value],
            ["№", "Мэргэжил", "Багш нарын нэр", "Даасан анги"],
        )
        self.assertEqual(sheet["H5"].value, "Даваа")
        self.assertEqual(sheet["V5"].value, "Мягмар")
        self.assertEqual(sheet["A3"].value, "Улирал: II улирал")
        self.assertEqual(sheet["C8"].value, "Математик")
        self.assertEqual(sheet["D8"].value, "teacher1@moes.edu.mn")
        self.assertEqual(sheet["AC8"].value, "7А 7Б")

    def test_schedule_status_only_matches_the_exact_uploaded_term(self):
        table = Mock()
        table.select.return_value.eq.return_value.execute.return_value = SimpleNamespace(data=[{
            "lessons": [
                {
                    "term_id": "term-2",
                    "teacher_id": "teacher-1",
                    "teacher_name": "Багш Нэр",
                    "teacher_email": "teacher1@moes.edu.mn",
                    "grade": 7,
                    "section": "А",
                    "subject": "Математик",
                    "weekday": 2,
                    "week_type": "all",
                    "lesson_number": 8,
                },
            ],
            "updated_at": "2026-11-24T01:00:00+00:00",
        }])
        table.select.return_value.eq.return_value = table.select.return_value.eq.return_value
        client = Mock()
        client.table.return_value = table

        with (
            patch("services.school_schedule_import._get_academic_year", return_value={"terms": [
                {"id": "term-1"},
                {"id": "term-2"},
            ]}),
            patch("services.school_schedule_import._client", return_value=client),
        ):
            first = get_schedule_status("2026-2027", "term-1")
            second = get_schedule_status("2026-2027", "term-2")

        self.assertFalse(first["uploaded"])
        self.assertIsNone(first["source_term_id"])
        self.assertTrue(second["uploaded"])
        self.assertEqual(second["source_term_id"], "term-2")
        self.assertEqual(second["preview_lessons"][0]["subject"], "Математик")
        self.assertEqual(second["preview_lessons"][0]["lesson_number"], 8)
