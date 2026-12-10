import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import Mock, call, patch

from routers.teachers_profile import get_my_attendance
from services.teacher_portal_common import teacher_attendance_records


class TeacherAttendanceFilteringTests(unittest.TestCase):
    def test_attendance_endpoint_without_filters_keeps_full_history_behavior(self):
        user = SimpleNamespace(id="teacher-id")
        with (
            patch("routers.teachers_profile.require_teacher", return_value=user),
            patch("routers.teachers_profile.teacher_attendance_records", return_value=[]) as load_records,
        ):
            result = get_my_attendance(authorization="Bearer token")

        self.assertEqual(result, {"attendance": []})
        load_records.assert_called_once_with(user)

    def test_mock_attendance_is_filtered_to_requested_months(self):
        user = SimpleNamespace(app_metadata={
            "teacher_attendance": [
                {"date": "2026-11-30", "status": "Ирсэн"},
                {"date": "2026-12-01", "status": "Хоцорсон"},
                {"date": "2026-10-31", "status": "Өвчтэй"},
            ],
        })
        with patch("services.teacher_portal_common.mock_data_enabled", return_value=True):
            records = teacher_attendance_records(user, {"2026-11", "2026-12"})

        self.assertEqual(
            records,
            [
                {"date": "2026-11-30", "status": "Ирсэн"},
                {"date": "2026-12-01", "status": "Хоцорсон"},
            ],
        )

    def test_attendance_endpoint_requests_selected_month_and_week_months(self):
        user = SimpleNamespace(id="teacher-id")
        with (
            patch("routers.teachers_profile.require_teacher", return_value=user),
            patch("routers.teachers_profile.teacher_attendance_records", return_value=[]) as load_records,
        ):
            result = get_my_attendance("2026-12-01", date(2026, 11, 30), "Bearer token")

        self.assertEqual(result, {"attendance": []})
        load_records.assert_called_once_with(user, {"2026-11", "2026-12"})

    def test_attendance_query_is_limited_to_requested_months(self):
        queries = []
        for _ in range(2):
            query = Mock()
            query.select.return_value = query
            query.eq.return_value = query
            query.gte.return_value = query
            query.lte.return_value = query
            query.order.return_value = query
            query.execute.return_value = SimpleNamespace(data=[])
            queries.append(query)
        client = Mock()
        client.table.side_effect = queries

        with (
            patch("services.teacher_portal_common.mock_data_enabled", return_value=False),
            patch("services.teacher_portal_common.supabase", client),
        ):
            records = teacher_attendance_records(
                SimpleNamespace(id="teacher-id"),
                {"2026-12", "2026-11"},
            )

        self.assertEqual(records, [])
        client.table.assert_has_calls([call("teacher_attendance"), call("teacher_attendance")])
        self.assertEqual(client.table.call_count, 2)
        queries[0].eq.assert_called_once_with("teacher_id", "teacher-id")
        queries[0].gte.assert_called_once_with("attendance_date", "2026-11-01")
        queries[0].lte.assert_called_once_with("attendance_date", "2026-11-30")
        queries[1].gte.assert_called_once_with("attendance_date", "2026-12-01")
        queries[1].lte.assert_called_once_with("attendance_date", "2026-12-31")


if __name__ == "__main__":
    unittest.main()
