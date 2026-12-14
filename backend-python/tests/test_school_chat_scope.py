import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException

from schemas.school_chat import ChatGroupCreate, ChatMessageCreate
from services.school_chat_access import _conversation_messages, _visible_broadcast
from services.school_chat_directory import list_chat_users
from services.school_chat_groups import create_chat_group
from services.school_chat_messages import create_chat_message


class SchoolChatScopeTests(unittest.TestCase):
    def setUp(self):
        self.manager = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"},
            user_metadata={"unit": ""},
        )

    def test_manager_broadcast_scope_only_shows_assigned_units_and_global(self):
        self.assertTrue(_visible_broadcast({"target_units": []}, self.manager))
        self.assertTrue(_visible_broadcast({"target_units": ["БУЗАН"]}, self.manager))
        self.assertFalse(_visible_broadcast({"target_units": ["НУЗАН"]}, self.manager))

    def test_manager_can_only_search_users_in_assigned_units(self):
        directory = [
            {"id": "teacher-buzan", "email": "buzan@moes.edu.mn", "user_metadata": {"unit": "БУЗАН"}},
            {"id": "teacher-nuzan", "email": "nuzan@moes.edu.mn", "user_metadata": {"unit": "НУЗАН"}},
        ]
        with patch("services.school_chat_directory._chat_directory", return_value=directory):
            results = list_chat_users(self.manager, "moes.edu")
        self.assertEqual([item["user_id"] for item in results], ["teacher-buzan"])

    def test_group_messages_are_visible_only_to_members(self):
        group = {
            "conversation_id": "group:abc",
            "participant_ids": ["manager-1", "teacher-1", "teacher-2"],
            "target_units": ["БУЗАН"],
        }
        with (
            patch("services.school_chat_access.get_chat_group", return_value=group),
            patch("services.school_chat_access._load_conversation_rows", return_value=[{"body": "Hello"}]) as load_rows,
        ):
            with self.assertRaises(HTTPException) as raised:
                _conversation_messages("group:abc", SimpleNamespace(id="teacher-3", app_metadata={}, user_metadata={}))
            self.assertEqual(raised.exception.status_code, 403)
            rows = _conversation_messages("group:abc", self.manager)
        self.assertEqual(rows[0]["body"], "Hello")
        self.assertEqual(load_rows.call_count, 1)

    def test_manager_cannot_send_broadcast_to_unassigned_unit(self):
        submission = ChatMessageCreate(conversation_id="broadcast", body="Hello", target_units=["НУЗАН"])
        with patch("services.school_chat_messages._require_database") as require_database:
            with self.assertRaises(HTTPException) as raised:
                create_chat_message(self.manager, submission)
        self.assertEqual(raised.exception.status_code, 403)
        require_database.assert_not_called()

    def test_chat_message_persists_file_attachments(self):
        attachments = [{
            "name": "schedule.xlsx",
            "url": "https://res.cloudinary.com/test/raw/upload/schedule.xlsx",
            "file_type": "document",
        }]
        submission = ChatMessageCreate(
            conversation_id="broadcast",
            body="See attached",
            target_units=["БУЗАН"],
            attachments=attachments,
        )
        table = SimpleNamespace(
            insert=lambda item: SimpleNamespace(execute=lambda: SimpleNamespace(data=[item])),
        )
        with (
            patch("services.school_chat_messages._require_database"),
            patch("services.school_chat_messages.supabase", SimpleNamespace(table=lambda _name: table)),
        ):
            result = create_chat_message(self.manager, submission)

        self.assertEqual(result["attachments"], attachments)

    def test_manager_cannot_create_group_with_unassigned_unit_member(self):
        directory = [
            self.manager,
            {"id": "teacher-buzan", "email": "buzan@moes.edu.mn", "user_metadata": {"unit": "БУЗАН"}},
            {"id": "teacher-nuzan", "email": "nuzan@moes.edu.mn", "user_metadata": {"unit": "НУЗАН"}},
        ]
        request = ChatGroupCreate(title="Group", participant_ids=["teacher-buzan", "teacher-nuzan"])
        with (
            patch("services.school_chat_groups._chat_directory", return_value=directory),
            patch("services.school_chat_groups._require_database") as require_database,
        ):
            with self.assertRaises(HTTPException) as raised:
                create_chat_group(self.manager, request)
        self.assertEqual(raised.exception.status_code, 403)
        require_database.assert_not_called()

    def test_manager_can_create_group_with_assigned_unit_members(self):
        directory = [
            {"id": "teacher-buzan-1", "email": "one@moes.edu.mn", "unit": "БУЗАН"},
            {"id": "teacher-buzan-2", "email": "two@moes.edu.mn", "unit": "БУЗАН"},
        ]
        request = ChatGroupCreate(
            title="БУЗАН баг",
            participant_ids=["teacher-buzan-1", "teacher-buzan-2"],
        )
        table = SimpleNamespace(
            insert=lambda item: SimpleNamespace(execute=lambda: SimpleNamespace(data=[item])),
        )
        with (
            patch("services.school_chat_groups._chat_directory", return_value=directory),
            patch("services.school_chat_groups._require_database"),
            patch("services.school_chat_groups.supabase", SimpleNamespace(table=lambda _name: table)),
        ):
            result = create_chat_group(self.manager, request)

        self.assertEqual(result["title"], "БУЗАН баг")
        self.assertEqual(result["participant_ids"], ["manager-1", "teacher-buzan-1", "teacher-buzan-2"])
        self.assertEqual(result["target_units"], ["БУЗАН"])


if __name__ == "__main__":
    unittest.main()
