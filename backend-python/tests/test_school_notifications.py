import unittest
from types import SimpleNamespace
from unittest.mock import patch

from services.school_notifications import list_notification_items


class SchoolNotificationTests(unittest.TestCase):
    def test_manager_notification_summary_contains_ids_for_each_board(self):
        manager = SimpleNamespace(
            id="manager-1",
            email="manager@example.edu",
            app_metadata={"role": "manager"},
            user_metadata={},
        )
        portal_records = {
            "teacher-1": {
                "trainings": [{"id": "training-1"}],
                "activities": [{"id": "activity-1"}],
                "evaluations": [{
                    "id": "evaluation-1",
                    "grade": 5,
                    "section": "А",
                    "subject": "Математик",
                    "level": "V",
                    "students_count": 20,
                    "average_score": 4,
                    "createdAt": "2026-01-01",
                }],
                "program_plans": [
                    {"id": "plan-1", "submittedAt": "2026-01-02", "review_status": "pending"},
                    {"id": "plan-2", "submittedAt": "2026-01-03", "approved": True},
                ],
            },
        }

        with (
            patch("services.school_notifications.list_announcements", return_value=[
                {"id": "announcement-1", "kind": "Мэдээлэл"},
                {"id": "announcement-2", "kind": "Зар"},
            ]),
            patch("services.school_notifications.list_chat_conversations", return_value=[
                {"unread_message_ids": ["message-1"]},
            ]),
            patch("services.school_notifications.list_school_surveys", return_value=[
                {"id": "survey-1", "payload": {"id": "survey-1", "created_by": "manager-1"}},
            ]),
            patch("services.school_notifications.list_survey_responses", return_value=[
                {"teacher_id": "teacher-2", "payload": {"survey_id": "survey-1"}},
            ]),
            patch("services.school_notifications.list_teacher_profiles", return_value=[
                {"user_id": "teacher-1", "role": "teacher"},
                {"user_id": "manager-1", "role": "manager"},
            ]),
            patch("services.school_notifications.list_teacher_portal_data_by_id", return_value=portal_records),
        ):
            items = list_notification_items(manager)

        self.assertEqual(
            {(item["category"], item["id"]) for item in items},
            {
                ("Мэдээлэл", "announcement-1"),
                ("Зар", "announcement-2"),
                ("Чат", "message-1"),
                ("Судалгаа", "survey-1"),
                ("Судалгаа", "survey-1:teacher-2"),
                ("Сургалт", "teacher-1:training-1"),
                ("Оролцоо", "teacher-1:activity-1"),
                ("Үнэлгээ", "teacher-1:evaluations:2026-01-01"),
                ("Хянах", "teacher-1:program-plan:2026-01-02"),
            },
        )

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


if __name__ == "__main__":
    unittest.main()
