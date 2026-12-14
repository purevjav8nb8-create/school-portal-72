import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException

from routers.teachers_admin_accounts import remove_teacher
from schemas.teachers import ManagerCreate, ManagerUnitUpdate
from services.manager_access import (
    manager_can_review_grade,
    manager_can_view_evaluation_grade,
    manager_units,
    require_manager_plan,
    require_manager_unit,
)
from services.teacher_account_admin import (
    create_manager_account,
    list_manageable_accounts,
    update_manager_unit,
)
from services.teacher_account_mutations import delete_teacher_account
from services.teacher_accounts import require_manageable_teacher


class ManagerAccessTests(unittest.TestCase):
    def test_primary_admin_can_delete_manager_from_admin_route(self):
        admin = SimpleNamespace(
            id="admin-1",
            email="admin@moes.edu.mn",
            app_metadata={"role": "admin"},
        )
        with (
            patch("routers.teachers_admin_accounts.require_admin", return_value=admin),
            patch("routers.teachers_admin_accounts.require_manageable_teacher"),
            patch("routers.teachers_admin_accounts.delete_teacher_account") as delete_account,
        ):
            result = remove_teacher("manager-1", authorization="Bearer admin-token")

        self.assertEqual(result, {"deleted": True})
        delete_account.assert_called_once_with("manager-1", allow_manager=True)

    def test_manager_account_deletion_requires_admin_override(self):
        manager_user = SimpleNamespace(
            app_metadata={"role": "manager"},
            user_metadata={"role": "manager"},
        )
        admin_api = SimpleNamespace(
            get_user_by_id=Mock(return_value=SimpleNamespace(user=manager_user)),
            delete_user=Mock(),
        )
        client = SimpleNamespace(auth=SimpleNamespace(admin=admin_api))

        with patch("services.teacher_account_mutations.supabase", client):
            with self.assertRaises(HTTPException) as error:
                delete_teacher_account("manager-1")

            self.assertEqual(error.exception.status_code, 403)
            admin_api.delete_user.assert_not_called()
            delete_teacher_account("manager-1", allow_manager=True)

        admin_api.delete_user.assert_called_once_with("manager-1")

    def test_manager_bands_map_to_teacher_units_and_grade_ranges(self):
        manager = SimpleNamespace(app_metadata={
            "role": "manager",
            "manager_bands": ["middle"],
            "manager_unit": "БУЗАН",
        })

        self.assertEqual(manager_units(manager), {"БУЗАН"})
        self.assertTrue(manager_can_review_grade(manager, 6))
        self.assertTrue(manager_can_review_grade(manager, 9))
        self.assertFalse(manager_can_review_grade(manager, 10))
        self.assertFalse(manager_can_review_grade(manager, 5))
        self.assertFalse("НУЗАН" in manager_units(manager))

    def test_assigned_manager_unit_takes_precedence_over_primary_band(self):
        manager = SimpleNamespace(app_metadata={
            "role": "manager",
            "manager_bands": ["primary", "middle"],
            "manager_unit": "БУЗАН",
        })

        self.assertEqual(manager_units(manager), {"БУЗАН"})

    def test_evaluation_visibility_groups_middle_and_high_grades(self):
        primary_manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["primary"]})
        middle_manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"]})
        high_manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["high"]})

        self.assertTrue(manager_can_view_evaluation_grade(primary_manager, 5))
        self.assertFalse(manager_can_view_evaluation_grade(primary_manager, 6))
        self.assertFalse(manager_can_view_evaluation_grade(middle_manager, 5))
        self.assertTrue(manager_can_view_evaluation_grade(middle_manager, 6))
        self.assertTrue(manager_can_view_evaluation_grade(middle_manager, 12))
        self.assertTrue(manager_can_view_evaluation_grade(high_manager, 6))
        self.assertTrue(manager_can_view_evaluation_grade(high_manager, 12))
        self.assertFalse(manager_can_view_evaluation_grade(high_manager, 13))

    def test_legacy_manager_with_assigned_unit_does_not_inherit_primary_unit(self):
        manager = SimpleNamespace(app_metadata={
            "role": "manager",
            "manager_unit": "БУЗАН",
        })

        self.assertEqual(manager_units(manager), {"БУЗАН"})

    def test_manager_cannot_manage_unassigned_unit_or_plan(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["primary"]})

        with self.assertRaises(HTTPException) as unit_error:
            require_manager_unit(manager, "НУЗАН")
        with self.assertRaises(HTTPException) as plan_error:
            require_manager_plan(manager, {"grade": 6})

        self.assertEqual(unit_error.exception.status_code, 403)
        self.assertEqual(plan_error.exception.status_code, 403)

    def test_middle_manager_without_assigned_unit_has_no_secondary_unit_access(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"]})

        self.assertEqual(manager_units(manager), set())

    def test_manager_can_manage_only_teacher_accounts_in_assigned_units(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["primary"]})
        teacher = {"auth_id": "teacher-1", "unit": "БАЗАН"}

        with (
            patch("services.teacher_account_admin.mock_data_enabled", return_value=True),
            patch("services.teacher_account_admin.get_mock_teacher_by_id", return_value=teacher),
        ):
            require_manageable_teacher(manager, "teacher-1", updated_unit="БАЗАН")
            with self.assertRaises(HTTPException) as changed_unit_error:
                require_manageable_teacher(manager, "teacher-1", updated_unit="НУЗАН")

            with patch(
                "services.teacher_account_admin.get_mock_teacher_by_id",
                return_value={"auth_id": "teacher-2", "unit": "БУЗАН"},
            ):
                with self.assertRaises(HTTPException) as unassigned_teacher_error:
                    require_manageable_teacher(manager, "teacher-2")

        self.assertEqual(changed_unit_error.exception.status_code, 403)
        self.assertEqual(unassigned_teacher_error.exception.status_code, 403)

    def test_manageable_account_listing_is_scoped_to_manager_units(self):
        manager = SimpleNamespace(app_metadata={
            "role": "manager",
            "manager_bands": ["primary", "middle"],
            "manager_unit": "БУЗАН",
        })
        teachers = [
            {"auth_id": "teacher-1", "email": "one@moes.edu.mn", "unit": "БУЗАН"},
            {"auth_id": "teacher-2", "email": "two@moes.edu.mn", "unit": "БАЗАН"},
            {"auth_id": "teacher-3", "email": "three@moes.edu.mn", "unit": "НУЗАН"},
        ]

        with (
            patch("services.teacher_account_admin.mock_data_enabled", return_value=True),
            patch("services.teacher_account_admin.load_mock_school_data", return_value={"teachers": teachers}),
        ):
            accounts = list_manageable_accounts("manager-1", manager=manager)

        self.assertEqual([account["id"] for account in accounts], ["teacher-1"])

    def test_manager_creation_requires_valid_scope(self):
        with self.assertRaises(ValueError):
            ManagerCreate(
                first_name="Менежер",
                last_name="Багш",
                email="manager@moes.edu.mn",
                password="secure1",
                manager_bands=[],
            )
        with self.assertRaises(ValueError):
            ManagerCreate(
                first_name="Менежер",
                last_name="Багш",
                email="manager@moes.edu.mn",
                password="secure1",
                manager_bands=["middle"],
            )
        manager = ManagerCreate(
            first_name="Менежер",
            last_name="Багш",
            email="manager@moes.edu.mn",
            password="secure1",
            manager_bands=["middle", "high"],
            manager_unit="НУЗАН",
        )
        self.assertEqual(manager.manager_bands, ["middle", "high"])
        self.assertEqual(manager.manager_unit, "НУЗАН")

    def test_existing_manager_unit_update_persists_auth_and_profile_metadata(self):
        manager = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager", "manager_bands": ["middle"]},
            user_metadata={"first_name": "Менежер"},
        )
        updated_manager = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "НУЗАН"},
            user_metadata={"first_name": "Менежер", "manager_unit": "НУЗАН", "unit": "НУЗАН"},
        )
        admin = SimpleNamespace(
            get_user_by_id=Mock(return_value=SimpleNamespace(user=manager)),
            update_user_by_id=Mock(return_value=SimpleNamespace(user=updated_manager)),
        )
        client = SimpleNamespace(auth=SimpleNamespace(admin=admin))

        with (
            patch("services.teacher_account_admin.supabase", client),
            patch("services.teacher_account_admin.save_teacher_profile") as save_profile,
        ):
            result = update_manager_unit("manager-1", ManagerUnitUpdate(manager_unit="НУЗАН"))

        self.assertEqual(result["manager_unit"], "НУЗАН")
        admin.update_user_by_id.assert_called_once_with("manager-1", {
            "app_metadata": {"role": "manager", "manager_bands": ["middle"], "manager_unit": "НУЗАН"},
            "user_metadata": {
                "first_name": "Менежер",
                "subject": "Дунд ангийн менежер",
                "manager_unit": "НУЗАН",
                "unit": "НУЗАН",
            },
        })
        save_profile.assert_called_once_with(updated_manager)

    def test_manager_creation_stores_the_selected_unit_in_auth_metadata(self):
        manager = ManagerCreate(
            first_name="Менежер",
            last_name="Багш",
            email="manager@moes.edu.mn",
            password="secure1",
            manager_bands=["middle"],
            manager_unit="БУЗАН",
        )
        created = SimpleNamespace(id="manager-1", user_metadata={})
        admin = SimpleNamespace(create_user=Mock(return_value=SimpleNamespace(user=created)))
        client = SimpleNamespace(auth=SimpleNamespace(admin=admin))

        with (
            patch("services.teacher_account_admin.supabase", client),
            patch("services.teacher_account_admin.save_teacher_profile") as save_profile,
        ):
            result = create_manager_account(manager)

        self.assertEqual(result["manager_unit"], "БУЗАН")
        admin.create_user.assert_called_once_with({
            "email": "manager@moes.edu.mn",
            "password": "secure1",
            "email_confirm": True,
            "user_metadata": {
                "first_name": "Менежер",
                "last_name": "Багш",
                "role": "manager",
                "subject": "Дунд ангийн менежер",
                "manager_bands": ["middle"],
                "manager_unit": "БУЗАН",
                "unit": "БУЗАН",
            },
            "app_metadata": {
                "role": "manager",
                "manager_bands": ["middle"],
                "manager_unit": "БУЗАН",
            },
        })
        save_profile.assert_called_once_with(created)


if __name__ == "__main__":
    unittest.main()
