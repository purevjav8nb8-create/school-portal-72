from datetime import date
from types import SimpleNamespace
from unittest.mock import Mock, patch
from fastapi import HTTPException
from _school_schedule_test_helpers import SchoolScheduleTestBase
from services.school_schedule_common import _lessons_for_term
from services.school_schedule_assignments import get_teacher_schedule_assignments, validate_teacher_schedule_assignment

class SchoolScheduleAssignmentTests(SchoolScheduleTestBase):
    def test_teacher_schedule_assignments_expand_combined_sections(self):
        client = Mock()
        years = [{
            "academic_year": "2026-2027",
            "start_date": "2026-09-01",
            "end_date": "2027-06-30",
            "terms": [],
        }]
        schedules = [{
            "academic_year": "2026-2027",
            "lessons": [
                {
                    "teacher_id": "teacher-1",
                    "grade": 10,
                    "section": "АБ",
                    "subject": "Математик",
                    "weekday": 1,
                    "week_type": "odd",
                    "lesson_number": 2,
                },
                {
                    "teacher_id": "teacher-1",
                    "grade": 10,
                    "section": "АБ",
                    "subject": "Математик",
                    "weekday": 1,
                    "week_type": "odd",
                    "lesson_number": 3,
                },
                {"teacher_id": "teacher-2", "grade": 10, "section": "В", "subject": "Физик"},
            ],
        }]
        with (
            patch("services.school_schedule_assignments.mock_data_enabled", return_value=False),
            patch("services.school_schedule_assignments._client", return_value=client),
            patch(
                "services.school_schedule_assignments._execute",
                side_effect=[
                    SimpleNamespace(data=years),
                    SimpleNamespace(data=schedules),
                ],
            ),
        ):
            assignments = get_teacher_schedule_assignments("teacher-1")

        self.assertEqual(
            {(item["grade"], item["section"], item["subject"]) for item in assignments},
            {(10, "А", "Математик"), (10, "Б", "Математик")},
        )
        self.assertTrue(all(item["start_date"] == "2026-09-01" for item in assignments))
        self.assertEqual(len(assignments), 4)
        self.assertEqual({item["lesson_number"] for item in assignments}, {2, 3})
        self.assertTrue(all(item["weekday"] == 1 and item["week_type"] == "odd" for item in assignments))
        self.assertTrue(all(item["academic_year_start_date"] == "2026-09-01" for item in assignments))

    def test_schedule_term_resolution_prefers_exact_then_previous_then_legacy(self):
        terms = [
            {"id": "first"},
            {"id": "second"},
            {"id": "third"},
        ]
        lessons = [
            {"term_id": "first", "subject": "Өмнөх улирал"},
            {"term_id": "third", "subject": "Идэвхтэй улирал"},
            {"subject": "Хуучин хуваарь"},
        ]

        selected, source_term = _lessons_for_term(lessons, terms, 2)

        self.assertEqual([item["subject"] for item in selected], ["Идэвхтэй улирал"])
        self.assertEqual(source_term, "third")
        selected, source_term = _lessons_for_term(lessons[:1] + lessons[2:], terms, 2)
        self.assertEqual([item["subject"] for item in selected], ["Өмнөх улирал"])
        self.assertEqual(source_term, "first")
        selected, source_term = _lessons_for_term([lessons[2]], terms, 2)
        self.assertEqual([item["subject"] for item in selected], ["Хуучин хуваарь"])
        self.assertEqual(source_term, "second")

    def test_schedule_assignments_reuse_most_recent_previous_term(self):
        year = {
            "academic_year": "2026-2027",
            "start_date": "2026-09-01",
            "end_date": "2027-06-30",
            "terms": [
                {"id": "term-1", "start_date": "2026-09-01", "end_date": "2026-10-01"},
                {"id": "term-2", "start_date": "2026-10-02", "end_date": "2026-11-01"},
                {"id": "term-3", "start_date": "2026-11-02", "end_date": "2026-12-01"},
            ],
        }
        schedule = {
            "academic_year": "2026-2027",
            "lessons": [
                {
                    "teacher_id": "teacher-1",
                    "grade": 2,
                    "section": "А",
                    "subject": "Хуучин хуваарь",
                    "weekday": 1,
                    "week_type": "all",
                    "lesson_number": 1,
                },
                {
                    "teacher_id": "teacher-1",
                    "term_id": "term-2",
                    "grade": 3,
                    "section": "Б",
                    "subject": "Өмнөх улирлын хуваарь",
                    "weekday": 2,
                    "week_type": "all",
                    "lesson_number": 2,
                },
            ],
        }
        with (
            patch("services.school_schedule_assignments.mock_data_enabled", return_value=False),
            patch("services.school_schedule_assignments._client"),
            patch(
                "services.school_schedule_assignments._execute",
                side_effect=[
                    SimpleNamespace(data=[year]),
                    SimpleNamespace(data=[schedule]),
                ],
            ),
        ):
            assignments = get_teacher_schedule_assignments("teacher-1")

        third_term = [item for item in assignments if item["start_date"] == "2026-11-02"]
        self.assertEqual(len(third_term), 1)
        self.assertEqual(third_term[0]["subject"], "Өмнөх улирлын хуваарь")
        self.assertEqual(third_term[0]["weekday"], 2)

    def test_teacher_evaluation_must_match_scheduled_class_subject_and_date(self):
        assignment = {
            "academic_year": "2026-2027",
            "start_date": "2026-09-01",
            "end_date": "2027-06-30",
            "grade": 10,
            "section": "А",
            "subject": "Математик",
        }
        with patch("services.school_schedule_assignments.get_teacher_schedule_assignments", return_value=[assignment]):
            validate_teacher_schedule_assignment("teacher-1", date(2026, 11, 21), 10, "А", "Математик")
            for evaluation_date, grade, section, subject in (
                (date(2027, 7, 1), 10, "А", "Математик"),
                (date(2026, 11, 21), 10, "Б", "Математик"),
                (date(2026, 11, 21), 10, "А", "Физик"),
            ):
                with self.subTest(evaluation_date=evaluation_date, grade=grade, section=section, subject=subject):
                    with self.assertRaises(HTTPException) as raised:
                        validate_teacher_schedule_assignment(
                            "teacher-1",
                            evaluation_date,
                            grade,
                            section,
                            subject,
                        )
                    self.assertEqual(raised.exception.status_code, 422)
