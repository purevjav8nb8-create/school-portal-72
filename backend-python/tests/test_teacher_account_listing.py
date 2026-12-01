import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import Mock, call, patch

from services.teacher_account_listing import list_teacher_accounts
from services.teacher_portal_storage_profiles import list_teacher_profiles as load_teacher_profiles


class TeacherAccountListingTests(unittest.TestCase):
    def test_uses_profile_table_and_attendance_table_without_auth_user_listing(self):
        profile = {
            "user_id": "teacher-1",
            "email": "teacher@moes.edu.mn",
            "first_name": "Test",
            "last_name": "Teacher",
            "unit": "БАЗАН",
            "subject": "Математик",
            "role": "teacher",
        }
        admin = SimpleNamespace(
            list_users=Mock(side_effect=AssertionError("Auth user list must not be used.")),
        )
        query = Mock()
        query.select.return_value = query
        query.eq.return_value = query
        query.gte.return_value = query
        query.lte.return_value = query
        query.in_.return_value = query
        query.order.return_value = query
        query.upsert.return_value = query
        query.execute.side_effect = [
            SimpleNamespace(data=[{"start_date": "2026-11-15", "end_date": "2027-06-30"}]),
            SimpleNamespace(data=[]),
            SimpleNamespace(data=[]),
            SimpleNamespace(data=[{
                "teacher_id": profile["user_id"],
                "attendance_date": "2026-11-15",
                "status": "Ирсэн",
            }]),
        ]
        client = SimpleNamespace(
            auth=SimpleNamespace(admin=admin),
            table=Mock(return_value=query),
        )

        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", return_value=[profile]),
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch("services.attendance_automation.supabase", client),
            patch("services.attendance_automation.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts()

        admin.list_users.assert_not_called()
        self.assertNotIn("lms_username", teachers[0])
        self.assertEqual(teachers[0]["daily_records"], [{"date": "2026-11-15", "status": "Ирсэн"}])
        self.assertNotIn("esis_id", teachers[0])
        self.assertNotIn("medle_id", teachers[0])
        self.assertNotIn("moes_id", teachers[0])
        client.table.assert_called_with("teacher_attendance")

    def test_external_login_ids_are_only_loaded_for_directory_export(self):
        profile = {
            "user_id": "teacher-1",
            "email": "teacher@moes.edu.mn",
            "first_name": "Test",
            "last_name": "Teacher",
            "unit": "БАЗАН",
            "subject": "Математик",
            "role": "teacher",
            "esis_id": "esis-user",
            "medle_id": "medle-user",
            "moes_id": "moes-user",
        }
        query = Mock()
        query.select.return_value = query
        query.in_.return_value = query
        query.order.return_value = query
        query.execute.return_value = SimpleNamespace(data=[])
        client = SimpleNamespace(table=Mock(return_value=query))
        profile_loader = Mock(return_value=[profile])

        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", profile_loader),
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch("services.teacher_account_listing.ensure_today_attendance"),
        ):
            regular_list = list_teacher_accounts()
            export_list = list_teacher_accounts(include_external_login_ids=True)

        self.assertNotIn("esis_id", regular_list[0])
        self.assertEqual(
            {key: export_list[0][key] for key in ("esis_id", "medle_id", "moes_id")},
            {"esis_id": "esis-user", "medle_id": "medle-user", "moes_id": "moes-user"},
        )
        profile_loader.assert_has_calls([call(), call(include_external_login_ids=True)])

    def test_export_profile_query_selects_ids_but_not_passwords(self):
        table_query = Mock()
        table_query.select.return_value = table_query
        client = SimpleNamespace(table=Mock(return_value=table_query))

        with (
            patch("services.teacher_portal_storage_profiles.common._client", return_value=client),
            patch("services.teacher_portal_storage_profiles.common._all_rows", return_value=[]),
        ):
            profiles = load_teacher_profiles(include_external_login_ids=True)

        self.assertEqual(profiles, [])
        table_query.select.assert_called_once_with(
            "user_id,email,first_name,last_name,unit,subject,role,esis_id,medle_id,moes_id"
        )


if __name__ == "__main__":
    unittest.main()
