import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from cryptography.fernet import Fernet
from fastapi import HTTPException, Response

from routers.teachers_profile import get_my_external_logins
from schemas.teachers import TeacherCreate
from services.external_login_credentials import (
    decrypt_password,
    encrypt_teacher_external_passwords,
    get_my_external_login_credentials,
)


class ExternalLoginCredentialTests(unittest.TestCase):
    def test_passwords_are_encrypted_and_can_be_decrypted(self):
        key = Fernet.generate_key().decode("ascii")
        teacher = TeacherCreate(
            first_name="Test",
            last_name="Teacher",
            email="teacher@moes.edu.mn",
            unit="БАЗАН",
            subject="Математик",
            password="portal-password",
            esis_id="esis-user",
            esis_pass="esis-password",
            medle_id="medle-user",
            medle_pass="medle-password",
            moes_id="moes-user",
            moes_pass="moes-password",
        )

        with patch.dict(os.environ, {"EXTERNAL_CREDENTIALS_ENCRYPTION_KEY": key}):
            stored = encrypt_teacher_external_passwords(teacher)
            self.assertNotEqual(stored["esis_pass"], "esis-password")
            self.assertNotEqual(stored["medle_pass"], "medle-password")
            self.assertNotEqual(stored["moes_pass"], "moes-password")
            self.assertEqual(decrypt_password(stored["esis_pass"]), "esis-password")
            self.assertEqual(decrypt_password(stored["medle_pass"]), "medle-password")
            self.assertEqual(decrypt_password(stored["moes_pass"]), "moes-password")
        self.assertNotIn("shared_login_pass", stored)
        self.assertEqual(stored["esis_id"], "esis-user")
        self.assertEqual(stored["medle_id"], "medle-user")
        self.assertEqual(stored["moes_id"], "moes-user")

    def test_portal_password_is_not_stored_as_an_external_login_credential(self):
        teacher = TeacherCreate(
            first_name="Test",
            last_name="Teacher",
            email="teacher@moes.edu.mn",
            unit="БАЗАН",
            subject="Математик",
            password="portal-password",
        )
        with patch.dict(os.environ, {}, clear=True):
            stored = encrypt_teacher_external_passwords(teacher)
        self.assertNotIn("shared_login_pass", stored)
        self.assertIsNone(stored["moes_pass"])

    def test_password_storage_requires_encryption_key(self):
        teacher = TeacherCreate(
            first_name="Test",
            last_name="Teacher",
            email="teacher@moes.edu.mn",
            unit="БАЗАН",
            subject="Математик",
            esis_pass="secret",
        )
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(HTTPException) as raised:
                encrypt_teacher_external_passwords(teacher)
        self.assertEqual(raised.exception.status_code, 503)

    def test_invalid_ciphertext_is_not_returned_as_plaintext(self):
        with patch.dict(os.environ, {"EXTERNAL_CREDENTIALS_ENCRYPTION_KEY": Fernet.generate_key().decode("ascii")}):
            with self.assertRaises(HTTPException):
                decrypt_password("not-encrypted")

    def test_credentials_are_loaded_only_for_the_authenticated_teacher(self):
        key = Fernet.generate_key()
        cipher = Fernet(key)
        profile = {
            "shared_login_pass": cipher.encrypt(b"legacy-shared-password").decode("ascii"),
            "esis_id": "esis-user",
            "esis_pass": cipher.encrypt(b"esis-password").decode("ascii"),
            "medle_id": "medle-user",
            "medle_pass": cipher.encrypt(b"medle-password").decode("ascii"),
            "moes_id": "moes-user",
            "moes_pass": cipher.encrypt(b"moes-password").decode("ascii"),
        }
        query = unittest.mock.Mock()
        query.select.return_value = query
        query.eq.return_value = query
        query.execute.return_value = SimpleNamespace(data=[profile])
        client = SimpleNamespace(table=unittest.mock.Mock(return_value=query))

        with (
            patch.dict(os.environ, {"EXTERNAL_CREDENTIALS_ENCRYPTION_KEY": key.decode("ascii")}),
            patch("services.external_login_credentials.storage._client", return_value=client),
            patch(
                "services.external_login_credentials.storage._execute",
                side_effect=lambda request, _detail: request.execute(),
            ),
        ):
            user = SimpleNamespace(id="teacher-id", email="teacher@moes.edu.mn")
            credentials = {
                provider: get_my_external_login_credentials(user, provider)
                for provider in ("gmail", "mozaik", "nuudel", "medle", "moes")
            }

        self.assertEqual(query.eq.call_count, 5)
        query.eq.assert_called_with("user_id", "teacher-id")
        self.assertEqual(credentials["gmail"], {"username": "teacher@moes.edu.mn", "password": "moes-password"})
        self.assertEqual(credentials["mozaik"], {"username": "moes-user", "password": "moes-password"})
        self.assertEqual(credentials["nuudel"], {"username": "esis-user", "password": "esis-password"})
        self.assertEqual(credentials["medle"], {"username": "medle-user", "password": "medle-password"})
        self.assertEqual(credentials["moes"], {"username": "moes-user", "password": "moes-password"})

    def test_external_login_route_is_private_and_not_cacheable(self):
        response = Response()
        user = SimpleNamespace(id="admin-id", email="admin@moes.edu.mn")
        with (
            patch("routers.teachers_profile.get_authenticated_user", return_value=user),
            patch(
                "routers.teachers_profile.get_my_external_login_credentials",
                return_value={"username": user.email, "password": "secret"},
            ) as load_credentials,
        ):
            result = get_my_external_logins("moes", response, "Bearer token")

        self.assertEqual(result, {"username": user.email, "password": "secret"})
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        load_credentials.assert_called_once_with(user, "moes")

    def test_external_login_route_rejects_unauthenticated_users(self):
        with (
            patch("routers.teachers_profile.get_authenticated_user", side_effect=HTTPException(status_code=401)),
            patch("routers.teachers_profile.get_my_external_login_credentials") as load_credentials,
        ):
            with self.assertRaises(HTTPException):
                get_my_external_logins("gmail", Response(), None)
        load_credentials.assert_not_called()


if __name__ == "__main__":
    unittest.main()
