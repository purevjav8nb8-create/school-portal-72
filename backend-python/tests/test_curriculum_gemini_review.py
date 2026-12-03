import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import BackgroundTasks, HTTPException
from cryptography.fernet import Fernet

from services.curriculum_gemini_review import anonymize_text, queue_curriculum_review, _request_assessment
from services.manager_gemini_credentials import (
    resolve_teacher_gemini_manager_id,
    save_manager_gemini_key,
)


class _ProfileQuery:
    def __init__(self):
        self.payload = {}

    def update(self, payload):
        self.payload = payload
        return self

    def eq(self, *_):
        return self

    def select(self, *_):
        return self

    def execute(self):
        return SimpleNamespace(data=[{"user_id": "manager-1"}])


class _ProfileClient:
    def __init__(self):
        self.query = _ProfileQuery()

    def table(self, _):
        return self.query


class CurriculumGeminiReviewTests(unittest.TestCase):
    def test_anonymizes_common_direct_identifiers(self):
        source = "bagsh@test.mn +976 99112233 регистр АБ12345678 https://example.com/doc"
        result = anonymize_text(source)

        self.assertNotIn("bagsh@test.mn", result)
        self.assertNotIn("99112233", result)
        self.assertNotIn("АБ12345678", result)
        self.assertNotIn("https://example.com", result)
        self.assertEqual(result.count("["), 4)

    def test_schedules_review_even_if_pending_state_cannot_be_saved(self):
        background_tasks = BackgroundTasks()
        with (
            patch("services.curriculum_gemini_review.curriculum_ai_enabled", return_value=True),
            patch(
                "services.curriculum_gemini_review._save_review",
                side_effect=HTTPException(status_code=503, detail="database unavailable"),
            ),
            self.assertLogs("services.curriculum_gemini_review", level="ERROR"),
        ):
            queue_curriculum_review(background_tasks, "teacher-1", "plan-1", 7, "Математик", "Төлөвлөгөө")

        self.assertEqual(len(background_tasks.tasks), 1)
        self.assertEqual(background_tasks.tasks[0].args[:2], ("teacher-1", "plan-1"))

    def test_manager_key_is_encrypted_before_storage_and_not_returned(self):
        key = Fernet.generate_key()
        client = _ProfileClient()
        user = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager"},
        )
        with (
            patch.dict(os.environ, {"GEMINI_KEYS_ENCRYPTION_KEY": key.decode("ascii")}),
            patch("services.manager_gemini_credentials.storage._client", return_value=client),
        ):
            result = save_manager_gemini_key(user, "test-gemini-api-key-123456")

        encrypted = client.query.payload["gemini_api_key_encrypted"]
        decrypted = Fernet(key).decrypt(encrypted.encode("ascii")).decode("utf-8")
        self.assertEqual(decrypted, "test-gemini-api-key-123456")
        self.assertNotEqual(encrypted, decrypted)
        self.assertNotIn("api_key", result)

    def test_requests_structured_assessment_with_api_key_in_header(self):
        response = SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {
                "candidates": [{
                    "content": {
                        "parts": [{
                            "text": '{"status":"aligned","summary":"Нийцсэн","evidence":["зорилт 1"],"confidence":0.8}'
                        }]
                    }
                }]
            },
        )
        with patch("services.curriculum_gemini_review.httpx.post", return_value=response) as post:
            result = _request_assessment("secret-key", "Зорилт", "Төлөвлөгөө")

        self.assertEqual(result.status, "aligned")
        args, kwargs = post.call_args
        self.assertNotIn("secret-key", args[0])
        self.assertEqual(kwargs["headers"]["x-goog-api-key"], "secret-key")
        self.assertIn("responseSchema", kwargs["json"]["generationConfig"])

    def test_auto_resolves_manager_only_when_there_is_one(self):
        teacher = [{"user_id": "teacher-1", "assigned_manager_id": None}]
        one_manager = [{"user_id": "manager-1", "email": "manager@moes.edu.mn"}]
        with patch(
            "services.manager_gemini_credentials._profile_rows",
            side_effect=[teacher, one_manager],
        ):
            self.assertEqual(resolve_teacher_gemini_manager_id("teacher-1"), "manager-1")

        multiple_managers = [
            {"user_id": "manager-1", "email": "manager@moes.edu.mn"},
            {"user_id": "manager-2", "email": "manager2@moes.edu.mn"},
        ]
        with patch(
            "services.manager_gemini_credentials._profile_rows",
            side_effect=[teacher, multiple_managers],
        ):
            self.assertIsNone(resolve_teacher_gemini_manager_id("teacher-1"))


if __name__ == "__main__":
    unittest.main()
