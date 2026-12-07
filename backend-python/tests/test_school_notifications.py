import unittest
from types import SimpleNamespace
from unittest.mock import patch

from services.school_notifications import list_notification_items


class SchoolNotificationTests(unittest.TestCase):
    def test_manager_notification_summary_only_loads_scoped_pending_plans(self):
        manager = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"},
            user_metadata={},
        )
        portal_records = {
            "teacher-1": {
                "program_plans": [
                    {"id": "plan-1", "grade": 7, "submittedAt": "2026-01-02", "review_status": "pending"},
                    {"id": "plan-2", "grade": 10, "submittedAt": "2026-01-03", "review_status": "pending"},
                    {"id": "plan-3", "grade": 7, "submittedAt": "2026-01-04", "approved": True},
                ],
            },
        }

        with (
            patch("services.school_notifications.list_announcements", return_value=[
                {"id": "announcement-1", "kind": "Зар"},
            ]) as announcements,
            patch("services.school_notifications.list_chat_conversations", return_value=[
                {"unread_message_ids": ["message-1"]},
            ]) as conversations,
            patch("services.school_notifications.list_teacher_profiles", return_value=[
                {"user_id": "teacher-1", "role": "teacher", "unit": "БУЗАН"},
                {"user_id": "manager-1", "role": "manager"},
            ]),
            patch("services.school_notifications.list_teacher_portal_data_by_id", return_value=portal_records),
        ):
            items = list_notification_items(manager)

        self.assertEqual(items, [
            {"id": "teacher-1:program-plan:2026-01-02", "category": "Хянах"},
            {"id": "announcement-1", "category": "Зар"},
            {"id": "message-1", "category": "Чат"},
        ])
        announcements.assert_called_once_with(manager)
        conversations.assert_called_once_with(manager)

    def test_teacher_notification_summary_includes_only_returned_plans(self):
        teacher = SimpleNamespace(
            id="teacher-1",
            email="teacher@example.edu",
            app_metadata={"role": "teacher"},
            user_metadata={},
        )

        with (
            patch("services.school_notifications.list_announcements", return_value=[]),
            patch("services.school_notifications.list_chat_conversations", return_value=[]),
            patch("services.school_notifications.get_portal_collection", return_value=[
                {"id": "plan-1", "submittedAt": "2026-01-02", "review_status": "returned"},
                {"id": "plan-2", "submittedAt": "2026-01-03", "review_status": "pending"},
            ]),
        ):
            items = list_notification_items(teacher)

        self.assertEqual(items, [{
            "id": "returned-program-plan:2026-01-02:returned",
            "category": "Хөтөлбөр",
        }])

    def test_admin_notifications_include_surveys_responses_announcements_and_chat(self):
        admin = SimpleNamespace(
            id="admin-1",
            email="admin@moes.edu.mn",
            app_metadata={"role": "admin"},
            user_metadata={},
        )

        with (
            patch("services.school_notifications.list_surveys", return_value=[
                {"id": "survey-1", "response_ids": ["teacher-1", "teacher-2"]},
            ]),
            patch("services.school_notifications.list_announcements", return_value=[
                {"id": "info-1", "kind": "Мэдээлэл"},
                {"id": "announcement-1", "kind": "Зар"},
            ]),
            patch("services.school_notifications.list_chat_conversations", return_value=[
                {"unread_message_ids": ["message-1"]},
            ]),
        ):
            items = list_notification_items(admin)

        self.assertEqual(items, [
            {"id": "survey-1", "category": "Судалгаа"},
            {"id": "survey-1:teacher-1", "category": "Судалгаа"},
            {"id": "survey-1:teacher-2", "category": "Судалгаа"},
            {"id": "info-1", "category": "Мэдээлэл"},
            {"id": "announcement-1", "category": "Зар"},
            {"id": "message-1", "category": "Чат"},
        ])


if __name__ == "__main__":
    unittest.main()
