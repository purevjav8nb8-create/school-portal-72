import unittest
from types import SimpleNamespace

from fastapi import HTTPException

from schemas.teachers import ManagerCreate
from services.manager_access import (
    manager_can_review_grade,
    manager_units,
    require_manager_plan,
    require_manager_unit,
)


class ManagerAccessTests(unittest.TestCase):
    def test_manager_bands_map_to_teacher_units_and_grade_ranges(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["middle"]})

        self.assertEqual(manager_units(manager), {"БУЗАН", "НУЗАН"})
        self.assertTrue(manager_can_review_grade(manager, 6))
        self.assertTrue(manager_can_review_grade(manager, 9))
        self.assertFalse(manager_can_review_grade(manager, 10))
        self.assertFalse(manager_can_review_grade(manager, 5))

    def test_manager_cannot_manage_unassigned_unit_or_plan(self):
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["primary"]})

        with self.assertRaises(HTTPException) as unit_error:
            require_manager_unit(manager, "НУЗАН")
        with self.assertRaises(HTTPException) as plan_error:
            require_manager_plan(manager, {"grade": 6})

        self.assertEqual(unit_error.exception.status_code, 403)
        self.assertEqual(plan_error.exception.status_code, 403)

    def test_manager_creation_requires_valid_scope(self):
        with self.assertRaises(ValueError):
            ManagerCreate(
                first_name="Менежер",
                last_name="Багш",
                email="manager@moes.edu.mn",
                password="secure1",
                manager_bands=[],
            )
        manager = ManagerCreate(
            first_name="Менежер",
            last_name="Багш",
            email="manager@moes.edu.mn",
            password="secure1",
            manager_bands=["middle", "high"],
        )
        self.assertEqual(manager.manager_bands, ["middle", "high"])


if __name__ == "__main__":
    unittest.main()
