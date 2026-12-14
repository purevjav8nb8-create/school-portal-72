import unittest
from datetime import date
from threading import Barrier, current_thread
from types import SimpleNamespace
from unittest.mock import Mock, call, patch

from routers.teachers import get_teachers
from services.teacher_account_listing import list_teacher_accounts, reconcile_teacher_profiles
from services.teacher_portal_storage_profiles import list_teacher_profiles as load_teacher_profiles


class TeacherAccountListingTests(unittest.TestCase):
    def test_admin_listing_includes_managers_but_not_admin_users(self):
        profiles = [
            {
                "user_id": "teacher-1",
                "email": "teacher@moes.edu.mn",
                "first_name": "Test",
                "last_name": "Teacher",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
            {
                "user_id": "manager-1",
                "email": "manager@moes.edu.mn",
                "first_name": "Test",
                "last_name": "Manager",
                "unit": "НУЗАН",
                "subject": "Менежмент",
                "role": "manager",
            },
            {
                "user_id": "admin-1",
                "email": "admin@moes.edu.mn",
                "first_name": "System",
                "last_name": "Admin",
                "unit": "БАЗАН",
                "subject": "Администратор",
                "role": "admin",
            },
        ]
        query = Mock()
        query.select.return_value = query
        query.in_.return_value = query
        query.gte.return_value = query
        query.lte.return_value = query
        query.order.return_value = query
        client = SimpleNamespace(table=Mock(return_value=query))
        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", return_value=profiles),
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch("services.teacher_account_listing.storage._all_rows", return_value=[]),
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            accounts = list_teacher_accounts(attendance_month=date(2026, 11, 1))

        self.assertEqual(
            [(account["auth_id"], account["role"]) for account in accounts],
            [("teacher-1", "teacher"), ("manager-1", "manager")],
        )

    def test_profile_reconciliation_checks_auth_users_concurrently(self):
        barrier = Barrier(2)
        threads = set()

        def get_user(user_id):
            threads.add(current_thread().ident)
            barrier.wait(timeout=2)
            return SimpleNamespace(user=SimpleNamespace(
                email=f"{user_id}@moes.edu.mn",
                user_metadata={
                    "first_name": user_id,
                    "last_name": "Teacher",
                    "unit": "БАЗАН",
                    "subject": "Математик",
                },
                app_metadata={"role": "teacher"},
            ))

        supabase_client = SimpleNamespace(
            auth=SimpleNamespace(admin=SimpleNamespace(get_user_by_id=Mock(side_effect=get_user))),
        )
        profiles = [
            {
                "user_id": user_id,
                "email": f"{user_id}@moes.edu.mn",
                "first_name": user_id,
                "last_name": "Teacher",
                "unit": "БАЗАН",
                "subject": "Математик",
                "role": "teacher",
            }
            for user_id in ("teacher-1", "teacher-2")
        ]

        with patch("services.teacher_account_listing.supabase", supabase_client):
            reconciled = reconcile_teacher_profiles(profiles)

        self.assertEqual(len(reconciled), 2)
        self.assertEqual(len(threads), 2)

    def test_profile_listing_reconciles_auth_and_profile_values_before_filtering(self):
        stale_profile = {
            "user_id": "teacher-1",
            "email": "anujin@moes.edu.mn",
            "first_name": "Анужин",
            "last_name": "Бат",
            "unit": "НУЗАН",
            "subject": "Тууз",
            "role": "teacher",
        }
        auth_user = SimpleNamespace(
            id="teacher-1",
            email="anujin@moes.edu.mn",
            updated_at="2026-12-10T10:00:00+00:00",
            app_metadata={"role": "teacher"},
            user_metadata={
                "first_name": "Анужин",
                "last_name": "Бат",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
        )
        upsert_query = Mock()
        upsert_query.upsert.return_value = upsert_query
        upsert_query.execute.return_value = SimpleNamespace(data=[])
        client = SimpleNamespace(
            auth=SimpleNamespace(admin=SimpleNamespace(
                get_user_by_id=Mock(return_value=SimpleNamespace(user=auth_user)),
            )),
            table=Mock(return_value=upsert_query),
        )

        with patch("services.teacher_account_listing.supabase", client):
            reconciled = reconcile_teacher_profiles([stale_profile])

        self.assertEqual(reconciled[0]["unit"], "БУЗАН")
        self.assertEqual(reconciled[0]["subject"], "Математик")
        upsert_query.upsert.assert_called_once_with(
            {
                "user_id": "teacher-1",
                "email": "anujin@moes.edu.mn",
                "first_name": "Анужин",
                "last_name": "Бат",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
            on_conflict="user_id",
        )
    def test_manager_training_request_loads_teacher_records(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_unit": "БУЗАН"})

        with (
            patch("routers.teachers.require_admin", return_value=manager),
            patch("routers.teachers.list_teacher_accounts", return_value=[{"auth_id": "teacher-1"}]) as load_accounts,
            patch("routers.teachers.school_today", return_value=date(2026, 12, 11)),
            patch("routers.teachers.ensure_today_attendance") as ensure_attendance,
        ):
            result = get_teachers(include="records", authorization="Bearer test")

        ensure_attendance.assert_called_once_with()
        load_accounts.assert_called_once_with(
            include_records=True,
            manager=manager,
            attendance_month=date(2026, 12, 11),
            attendance_week_month=None,
        )
        self.assertEqual(result, [{"auth_id": "teacher-1"}])

    def test_manager_loads_only_profiles_from_assigned_units(self):
        profile = {
            "user_id": "teacher-1",
            "email": "teacher@moes.edu.mn",
            "first_name": "Test",
            "last_name": "Teacher",
            "unit": "БУЗАН",
            "subject": "Математик",
            "role": "teacher",
        }
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_unit": "БУЗАН"})
        query = Mock()
        query.select.return_value = query
        query.in_.return_value = query
        query.gte.return_value = query
        query.lte.return_value = query
        query.order.return_value = query
        client = SimpleNamespace(table=Mock(return_value=query))
        auth_user_lookup = Mock(side_effect=AssertionError("Manager listings should not make per-user Auth requests."))
        client.auth = SimpleNamespace(admin=SimpleNamespace(get_user_by_id=auth_user_lookup))

        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", return_value=[profile]) as load_profiles,
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch("services.teacher_account_listing.storage._all_rows", return_value=[]),
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts(
                manager=manager,
                attendance_month=date(2026, 11, 1),
            )

        load_profiles.assert_called_once_with(include_external_login_ids=False, units={"БУЗАН"})
        auth_user_lookup.assert_not_called()
        self.assertEqual([teacher["auth_id"] for teacher in teachers], ["teacher-1"])
        self.assertEqual(client.table.call_args.args, ("teacher_attendance",))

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
        client = SimpleNamespace(
            auth=SimpleNamespace(admin=admin),
            table=Mock(return_value=query),
        )

        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", return_value=[profile]),
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch(
                "services.teacher_account_listing.storage._all_rows",
                return_value=[{
                    "teacher_id": profile["user_id"],
                    "attendance_date": "2026-11-15",
                    "status": "Ирсэн",
                }],
            ),
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts(attendance_month=date(2026, 11, 1))

        admin.list_users.assert_not_called()
        self.assertNotIn("lms_username", teachers[0])
        self.assertEqual(teachers[0]["daily_records"], [{"date": "2026-11-15", "status": "Ирсэн"}])
        self.assertNotIn("esis_id", teachers[0])
        self.assertNotIn("medle_id", teachers[0])
        self.assertNotIn("moes_id", teachers[0])
        query.gte.assert_called_once_with("attendance_date", "2026-11-01")
        query.lte.assert_called_once_with("attendance_date", "2026-11-30")
        query.upsert.assert_not_called()
        client.table.assert_called_with("teacher_attendance")

    def test_selected_historical_month_includes_current_month_for_today_status(self):
        profile = {
            "user_id": "teacher-1",
            "email": "teacher@moes.edu.mn",
            "first_name": "Test",
            "last_name": "Teacher",
            "unit": "БАЗАН",
            "subject": "Математик",
            "role": "teacher",
        }
        query = Mock()
        query.select.return_value = query
        query.in_.return_value = query
        query.gte.return_value = query
        query.lte.return_value = query
        query.order.return_value = query
        client = SimpleNamespace(table=Mock(return_value=query))

        with (
            patch("services.teacher_account_listing.supabase", client),
            patch("services.teacher_account_listing.mock_data_enabled", return_value=False),
            patch("services.teacher_account_listing.list_teacher_profiles", return_value=[profile]),
            patch("services.teacher_account_listing.list_teacher_portal_data_by_id", return_value={}),
            patch(
                "services.teacher_account_listing.storage._all_rows",
                side_effect=[
                    [{
                        "teacher_id": profile["user_id"],
                        "attendance_date": "2026-10-14",
                        "status": "Өвчтэй",
                    }],
                    [{
                        "teacher_id": profile["user_id"],
                        "attendance_date": "2026-11-15",
                        "status": "Ирсэн",
                    }],
                ],
            ) as load_attendance,
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts(
                attendance_month=date(2026, 10, 1),
                attendance_week_month=date(2026, 11, 1),
            )

        self.assertEqual(teachers[0]["attendance"], "Ирсэн")
        self.assertEqual(
            teachers[0]["daily_records"],
            [
                {"date": "2026-10-14", "status": "Өвчтэй"},
                {"date": "2026-11-15", "status": "Ирсэн"},
            ],
        )
        self.assertEqual(load_attendance.call_count, 2)

    def test_mock_listing_does_not_fill_missing_workday_attendance(self):
        teacher = {
            "auth_id": "teacher-1",
            "first_name": "Test",
            "last_name": "Teacher",
            "email": "teacher@moes.edu.mn",
            "unit": "БАЗАН",
            "subject": "Математик",
            "attendance": [],
        }
        with (
            patch("services.teacher_account_listing.mock_data_enabled", return_value=True),
            patch("services.teacher_account_listing.load_mock_school_data", return_value={"teachers": [teacher]}),
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts(attendance_month=date(2026, 11, 1))

        self.assertEqual(teachers[0]["attendance"], "Бүртгэгдээгүй")
        self.assertEqual(teachers[0]["daily_records"], [])

    def test_mock_listing_includes_records_for_admin_and_manager(self):
        teacher = {
            "auth_id": "teacher-1",
            "first_name": "Test",
            "last_name": "Teacher",
            "email": "teacher@moes.edu.mn",
            "unit": "БУЗАН",
            "subject": "Математик",
            "attendance": [],
            "trainings": [{"id": "training-1", "name": "Сургалт"}],
            "evaluations": [{"id": "evaluation-1", "grade": 7}],
        }
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_unit": "БУЗАН", "manager_bands": ["middle"]})

        with (
            patch("services.teacher_account_listing.mock_data_enabled", return_value=True),
            patch("services.teacher_account_listing.load_mock_school_data", return_value={"teachers": [teacher]}),
            patch("services.teacher_account_listing.school_today", return_value=date(2026, 11, 15)),
        ):
            teachers = list_teacher_accounts(include_records=True, manager=manager)

        self.assertEqual(teachers[0]["training_records"], teacher["trainings"])
        self.assertEqual(teachers[0]["evaluation_records"], teacher["evaluations"])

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
            patch("services.teacher_account_listing.storage._all_rows", return_value=[]),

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
            "user_id,email,first_name,last_name,unit,subject,role,updated_at,esis_id,medle_id,moes_id"
        )

    def test_profile_query_filters_to_requested_units(self):
        table_query = Mock()
        table_query.select.return_value = table_query
        table_query.in_.return_value = table_query
        client = SimpleNamespace(table=Mock(return_value=table_query))

        with (
            patch("services.teacher_portal_storage_profiles.common._client", return_value=client),
            patch("services.teacher_portal_storage_profiles.common._all_rows", return_value=[]),
        ):
            profiles = load_teacher_profiles(units={"НУЗАН", "БУЗАН"})

        self.assertEqual(profiles, [])
        table_query.in_.assert_called_once_with("unit", ["БУЗАН", "НУЗАН"])


if __name__ == "__main__":
    unittest.main()
