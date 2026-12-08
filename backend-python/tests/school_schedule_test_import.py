from types import SimpleNamespace
from unittest.mock import Mock, patch
from fastapi import HTTPException
from _school_schedule_test_helpers import SchoolScheduleTestBase
from services.school_schedule_import import import_teacher_schedule, _parse_schedule_file, _parse_schedule_rows

class SchoolScheduleImportTests(SchoolScheduleTestBase):
    def test_timetable_homeroom_does_not_depend_on_teacher_unit(self):
        file = self._timetable_file([
            ("Математик", "Б. Болд", "12б", {1: "12б"}, {}),
        ])

        profiles = self._timetable_profiles()
        profiles[0]["unit"] = "БАЗАН"

        lessons, homerooms, _ = _parse_schedule_file(file, profiles)

        self.assertEqual(lessons[0]["grade"], 12)
        self.assertEqual(homerooms["teacher-1"][0]["grade"], 12)

    def test_import_school_timetable_extracts_lessons_and_homeroom_classes(self):
        file = self._timetable_file([
            ("Математик", "Б. Болд", "6а", {1: "6а", 8: "6б"}, {}),
            ("", "С. Сүрэн", "", {}, {1: "7в", 2: "10аб"}),
        ])

        with (
            patch("services.school_schedule_import._get_academic_year", return_value={"academic_year": "2026-2027"}),
            patch("services.school_schedule_import.list_teacher_profiles", return_value=self._timetable_profiles()),
            patch("services.school_schedule_import.replace_teacher_homeroom_classes") as save_classes,
            patch("services.school_schedule_import._client") as client_factory,
        ):
            client = Mock()
            client.rpc.return_value.execute.return_value = SimpleNamespace(data=[])
            client_factory.return_value = client
            result = import_teacher_schedule("2026-2027", file, SimpleNamespace(id="admin-id"))

        self.assertEqual(result, {
            "imported_lessons": 4,
            "teachers": 2,
            "homeroom_teachers": 2,
            "homeroom_classes": 1,
        })
        rpc_name, rpc_params = client.rpc.call_args.args
        self.assertEqual(rpc_name, "merge_school_teacher_schedule")
        self.assertIsNone(rpc_params["p_term_id"])
        self.assertEqual(rpc_params["p_uploaded_by"], "admin-id")
        lessons = rpc_params["p_lessons"]
        self.assertEqual(
            [(item["teacher_id"], item["weekday"], item["lesson_number"], item["subject"]) for item in lessons],
            [
                ("teacher-1", 1, 1, "Математик"),
                ("teacher-1", 1, 8, "Математик"),
                ("teacher-2", 2, 1, "Математик"),
                ("teacher-2", 2, 2, "Математик"),
            ],
        )
        self.assertEqual(lessons[3]["grade"], 10)
        self.assertEqual(lessons[3]["section"], "АБ")
        self.assertEqual(save_classes.call_count, 2)
        self.assertEqual(save_classes.call_args_list[0].args[1], [
            {"grade": 6, "section": "А", "weekly_hours": 0, "homeroom": True},
        ])
        self.assertEqual(save_classes.call_args_list[1].args[1], [])

    def test_school_timetable_rejects_scheduled_row_without_teacher_name(self):
        file = self._timetable_file([
            ("Математик", "Б. Болд", "6а", {1: "6а"}, {}),
            ("", "", "", {}, {1: "7в"}),
        ])

        with self.assertRaises(HTTPException) as raised:
            _parse_schedule_rows(file, self._timetable_profiles())

        self.assertEqual(raised.exception.status_code, 422)
        self.assertIn("9-р мөр: багшийн нэр хоосон", raised.exception.detail)

    def test_term_import_uses_atomic_server_side_schedule_merge(self):
        lesson = {
            "teacher_id": "teacher-1",
            "teacher_email": "teacher@moes.edu.mn",
            "teacher_name": "Б. Болд",
            "grade": 7,
            "section": "А",
            "subject": "Математик",
            "weekday": 1,
            "week_type": "all",
            "lesson_number": 1,
        }
        client = Mock()
        client.rpc.return_value.execute.return_value = SimpleNamespace(data=[])

        with (
            patch("services.school_schedule_import._get_academic_year", return_value={
                "academic_year": "2026-2027",
                "terms": [{"id": "term-1"}],
            }),
            patch("services.school_schedule_import.list_teacher_profiles", return_value=[]),
            patch("services.school_schedule_import._parse_schedule_file", return_value=([lesson], None, {})),
            patch("services.school_schedule_import._client", return_value=client),
        ):
            import_teacher_schedule(
                "2026-2027",
                Mock(),
                SimpleNamespace(id="manager-id"),
                term_id="term-1",
            )

        rpc_name, rpc_params = client.rpc.call_args.args
        self.assertEqual(rpc_name, "merge_school_teacher_schedule")
        self.assertEqual(rpc_params["p_term_id"], "term-1")
        self.assertEqual(rpc_params["p_lessons"][0]["term_id"], "term-1")

    def test_schedule_import_resolves_teacher_and_maps_mongolian_values(self):
        teacher = {
            "user_id": "teacher-id",
            "email": "teacher@moes.edu.mn",
            "first_name": "Болд",
            "last_name": "Б.",
            "role": "teacher",
        }

        lessons = _parse_schedule_rows(
            self._schedule_file([
                ["teacher@moes.edu.mn", 10, "а", "Математик", "Даваа", "Тэгш", 2],
            ]),
            [teacher],
        )

        self.assertEqual(lessons, [{
            "teacher_id": "teacher-id",
            "teacher_email": "teacher@moes.edu.mn",
            "teacher_name": "Б. Болд",
            "grade": 10,
            "section": "А",
            "subject": "Математик",
            "weekday": 1,
            "week_type": "even",
            "lesson_number": 2,
        }])

    def test_schedule_import_rejects_overlapping_week_types(self):
        teacher = {"user_id": "teacher-id", "email": "teacher@moes.edu.mn", "role": "teacher"}

        with self.assertRaises(HTTPException) as raised:
            _parse_schedule_rows(
                self._schedule_file([
                    ["teacher@moes.edu.mn", 10, "А", "Математик", "Даваа", "Бүх", 2],
                    ["teacher@moes.edu.mn", 10, "Б", "Физик", "Даваа", "Тэгш", 2],
                ]),
                [teacher],
            )

        self.assertEqual(raised.exception.status_code, 422)
        self.assertIn("давхар хуваарьтай", raised.exception.detail)
