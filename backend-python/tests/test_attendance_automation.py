import unittest
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from routers.teachers_admin import backfill_yesterday_attendance, run_scheduled_attendance
from services.attendance_automation import (
    ensure_today_attendance,
    has_teacher_identity,
    next_attendance_run,
    school_today,
    validate_attendance_edit_date,
)


class AttendanceAutomationTests(unittest.TestCase):
    def test_teacher_identity_requires_at_least_one_profile_identity_field(self):
        self.assertFalse(has_teacher_identity({"email": "", "first_name": "", "last_name": ""}))
        self.assertTrue(has_teacher_identity({"email": "teacher@moes.edu.mn"}))

    def test_school_today_uses_ulaanbaatar_timezone(self):
        with patch("services.attendance_automation.datetime") as mocked_datetime:
            mocked_datetime.now.side_effect = lambda zone: datetime(
                2026, 12, 7, 16, tzinfo=timezone.utc
            ).astimezone(zone)

            result = school_today()

        self.assertEqual(result, date(2026, 12, 8))
        mocked_datetime.now.assert_called_once_with(ZoneInfo("Asia/Ulaanbaatar"))

    def test_attendance_scheduler_targets_seven_am_in_ulaanbaatar(self):
        timezone = ZoneInfo("Asia/Ulaanbaatar")

        before_seven = next_attendance_run(datetime(2026, 12, 8, 6, 59, tzinfo=timezone))
        after_seven = next_attendance_run(datetime(2026, 12, 8, 7, 0, tzinfo=timezone))

        self.assertEqual(before_seven, datetime(2026, 12, 8, 7, 0, tzinfo=timezone))
        self.assertEqual(after_seven, datetime(2026, 12, 9, 7, 0, tzinfo=timezone))

    def test_attendance_cron_endpoint_requires_configured_secret(self):
        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaises(HTTPException) as error:
                run_scheduled_attendance("provided-secret")

        self.assertEqual(error.exception.status_code, 503)

    def test_attendance_cron_endpoint_rejects_invalid_secret(self):
        with patch.dict("os.environ", {"ATTENDANCE_CRON_SECRET": "expected-secret"}):
            with patch("routers.teachers_admin.ensure_today_attendance") as ensure:
                with self.assertRaises(HTTPException) as error:
                    run_scheduled_attendance("wrong-secret")

        self.assertEqual(error.exception.status_code, 401)
        ensure.assert_not_called()

    def test_attendance_cron_endpoint_runs_for_valid_secret(self):
        with (
            patch.dict("os.environ", {"ATTENDANCE_CRON_SECRET": "expected-secret"}),
            patch("routers.teachers_admin.ensure_today_attendance") as ensure,
            patch(
                "routers.teachers_admin.school_today",
                return_value=date(2026, 12, 8),
            ),
        ):
            result = run_scheduled_attendance("expected-secret")

        ensure.assert_called_once_with()
        self.assertEqual(result, {"status": "ok", "date": "2026-12-08"})

    def test_temporary_backfill_endpoint_targets_yesterday(self):
        with (
            patch.dict("os.environ", {"ATTENDANCE_CRON_SECRET": "expected-secret"}),
            patch(
                "routers.teachers_admin.school_today",
                return_value=date(2026, 12, 10),
            ),
            patch("routers.teachers_admin.ensure_today_attendance") as ensure,
        ):
            result = backfill_yesterday_attendance("expected-secret")

        ensure.assert_called_once_with(attendance_date=date(2026, 12, 9))
        self.assertEqual(result, {"status": "ok", "date": "2026-12-09"})

    def test_auto_fills_today_only_and_does_not_backfill_missed_workdays(self):
        today = date(2026, 12, 8)
        teachers = [
            {"user_id": "teacher-1", "role": "teacher", "email": "one@moes.edu.mn"},
            {"user_id": "teacher-2", "role": "teacher", "email": "two@moes.edu.mn"},
        ]
        holiday_query = Mock()
        attendance_query = Mock()
        holiday_query.select.return_value = holiday_query
        holiday_query.eq.return_value = holiday_query
        holiday_query.execute.return_value = SimpleNamespace(data=[])
        attendance_query.select.return_value = attendance_query
        attendance_query.eq.return_value = attendance_query
        attendance_query.in_.return_value = attendance_query
        attendance_query.upsert.return_value = attendance_query
        attendance_query.execute.return_value = SimpleNamespace(data=[])

        with (
            patch("services.attendance_automation.mock_data_enabled", return_value=False),
            patch("services.attendance_automation.supabase") as client,
            patch("services.attendance_automation.storage._all_rows", return_value=[
                {"teacher_id": "teacher-1", "attendance_date": today.isoformat(), "status": "Өвчтэй"},
            ]) as load_existing,
            patch("services.attendance_automation.school_today", return_value=today),
        ):
            client.table.side_effect = [holiday_query, attendance_query, attendance_query]

            ensure_today_attendance(teachers)

        load_existing.assert_called_once()
        attendance_query.eq.assert_called_once_with("attendance_date", today.isoformat())
        attendance_query.gte.assert_not_called()
        attendance_query.upsert.assert_called_once_with(
            [{
                "teacher_id": "teacher-2",
                "attendance_date": today.isoformat(),
                "status": "Ирсэн",
            }],
            on_conflict="teacher_id,attendance_date",
            ignore_duplicates=True,
        )

    def test_mock_auto_fills_only_today(self):
        today = date(2026, 12, 8)
        teacher = {
            "auth_id": "teacher-1",
            "email": "teacher@moes.edu.mn",
            "attendance": [{"date": "2026-12-07", "status": "Ирсэн"}],
        }
        with (
            patch("services.attendance_automation.mock_data_enabled", return_value=True),
            patch("services.attendance_automation.load_mock_school_data", return_value={"teachers": [teacher]}),
            patch("services.attendance_automation.update_mock_teacher_attendance") as update_attendance,
            patch("services.attendance_automation.school_today", return_value=today),
        ):
            ensure_today_attendance()

        update_attendance.assert_called_once_with(
            "teacher-1",
            {"date": today.isoformat(), "status": "Ирсэн"},
        )

    def test_attendance_backfill_uses_requested_date_and_preserves_existing_rows(self):
        target_date = date(2026, 12, 9)
        teachers = [
            {"user_id": "teacher-1", "role": "teacher", "email": "one@moes.edu.mn"},
            {"user_id": "teacher-2", "role": "teacher", "email": "two@moes.edu.mn"},
        ]
        holiday_query = Mock()
        attendance_query = Mock()
        holiday_query.select.return_value = holiday_query
        holiday_query.eq.return_value = holiday_query
        holiday_query.execute.return_value = SimpleNamespace(data=[])
        attendance_query.select.return_value = attendance_query
        attendance_query.eq.return_value = attendance_query
        attendance_query.in_.return_value = attendance_query
        attendance_query.upsert.return_value = attendance_query
        attendance_query.execute.return_value = SimpleNamespace(data=[])

        with (
            patch("services.attendance_automation.mock_data_enabled", return_value=False),
            patch("services.attendance_automation.supabase") as client,
            patch("services.attendance_automation.storage._all_rows", return_value=[
                {"teacher_id": "teacher-1", "attendance_date": target_date.isoformat(), "status": "Өвчтэй"},
            ]),
        ):
            client.table.side_effect = [holiday_query, attendance_query, attendance_query]

            ensure_today_attendance(teachers, attendance_date=target_date)

        attendance_query.eq.assert_called_once_with("attendance_date", target_date.isoformat())
        attendance_query.upsert.assert_called_once_with(
            [{
                "teacher_id": "teacher-2",
                "attendance_date": target_date.isoformat(),
                "status": "Ирсэн",
            }],
            on_conflict="teacher_id,attendance_date",
            ignore_duplicates=True,
        )

    def test_attendance_edit_window_is_limited_to_the_last_30_days(self):
        today = date(2026, 12, 8)

        validate_attendance_edit_date(date(2026, 11, 8), today)
        validate_attendance_edit_date(date(2026, 12, 1), today)
        validate_attendance_edit_date(today, today)
        with self.assertRaises(HTTPException):
            validate_attendance_edit_date(date(2026, 11, 7), today)
        with self.assertRaises(HTTPException):
            validate_attendance_edit_date(date(2026, 12, 9), today)


if __name__ == "__main__":
    unittest.main()
