import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from schemas.teachers import TeacherCreate
from services.teacher_account_mutations import create_teacher_account, update_teacher_account
from schemas.teachers import TeacherUpdate


class TeacherAccountMutationTests(unittest.TestCase):
    def test_account_without_password_sends_invitation_and_never_returns_password(self):
        created_user = SimpleNamespace(id="teacher-id")
        admin = SimpleNamespace(
            invite_user_by_email=Mock(return_value=SimpleNamespace(user=created_user)),
            create_user=Mock(),
        )
        client = SimpleNamespace(auth=SimpleNamespace(admin=admin))
        teacher = TeacherCreate(
            first_name="Test",
            last_name="Teacher",
            email="teacher@moes.edu.mn",
            unit="БАЗАН",
            subject="Математик",
        )

        with (
            patch("services.teacher_account_mutations.supabase", client),
            patch("services.teacher_account_mutations.save_teacher_profile"),
        ):
            result = create_teacher_account(teacher)

        admin.invite_user_by_email.assert_called_once()
        admin.create_user.assert_not_called()
        self.assertEqual(result["auth_id"], "teacher-id")
        self.assertTrue(result["invitation_sent"])
        self.assertNotIn("password", result)

    def test_update_account_persists_subject_to_profile_and_returns_it(self):
        current_user = SimpleNamespace(
            id="teacher-id",
            email="anujin@moes.edu.mn",
            user_metadata={"first_name": "Анужин", "last_name": "Бат", "unit": "БУЗАН", "subject": "Тууз", "role": "teacher"},
            app_metadata={"role": "teacher"},
        )
        updated_user = SimpleNamespace(
            id="teacher-id",
            email="anujin@moes.edu.mn",
            user_metadata={
                "first_name": "Анужин",
                "last_name": "Бат",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
            app_metadata={"role": "teacher"},
        )
        admin = SimpleNamespace(
            get_user_by_id=Mock(return_value=SimpleNamespace(user=current_user)),
            update_user_by_id=Mock(return_value=SimpleNamespace(user=updated_user)),
        )
        profile_query = Mock()
        profile_query.upsert.return_value = profile_query
        profile_query.execute.return_value = SimpleNamespace(data=[])
        client = SimpleNamespace(
            auth=SimpleNamespace(admin=admin),
            table=Mock(return_value=profile_query),
        )
        update = TeacherUpdate(
            first_name="Анужин",
            last_name="Бат",
            unit="БУЗАН",
            subject="Математик",
        )

        with (
            patch("services.teacher_account_mutations.supabase", client),
            patch("services.teacher_account_mutations.save_teacher_profile") as save_profile,
        ):
            result = update_teacher_account("teacher-id", update)

        save_profile.assert_called_once_with(
            updated_user,
            profile_metadata={
                "first_name": "Анужин",
                "last_name": "Бат",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
        )
        admin.update_user_by_id.assert_called_once()
        profile_query.upsert.assert_called_once_with(
            {
                "user_id": "teacher-id",
                "email": "anujin@moes.edu.mn",
                "first_name": "Анужин",
                "last_name": "Бат",
                "unit": "БУЗАН",
                "subject": "Математик",
                "role": "teacher",
            },
            on_conflict="user_id",
        )
        self.assertEqual(result["subject"], "Математик")


if __name__ == "__main__":
    unittest.main()
