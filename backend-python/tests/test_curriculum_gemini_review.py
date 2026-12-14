import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi import BackgroundTasks, HTTPException
from cryptography.fernet import Fernet

from services.curriculum_gemini_review import (
    AlignmentAssessment,
    _request_assessment,
    _resolve_model,
    anonymize_text,
    queue_curriculum_document_review,
    queue_curriculum_review,
    review_submitted_plan_document,
    review_submitted_plan,
)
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
    def test_retired_model_configuration_uses_current_flash_lite_model(self):
        self.assertEqual(_resolve_model("gemini-2.5-flash"), "gemini-3.5-flash-lite")
        self.assertEqual(_resolve_model("custom-model"), "custom-model")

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

    def test_document_extraction_runs_in_background_and_marks_unreadable_files_failed(self):
        background_tasks = BackgroundTasks()
        with (
            patch("services.curriculum_gemini_review.curriculum_ai_enabled", return_value=True),
            patch("services.curriculum_gemini_review._save_review"),
        ):
            queue_curriculum_document_review(
                background_tasks,
                "teacher-1",
                "plan-1",
                7,
                "Математик",
                "https://example.test/plan.pdf",
                "plan.pdf",
            )

        task = background_tasks.tasks[0]
        self.assertIs(task.func, review_submitted_plan_document)
        self.assertEqual(
            task.args,
            (
                "teacher-1",
                "plan-1",
                7,
                "Математик",
                "https://example.test/plan.pdf",
                "plan.pdf",
            ),
        )
        with (
            patch(
                "services.curriculum_gemini_review.read_plan_text",
                side_effect=HTTPException(status_code=422, detail="Unreadable"),
            ),
            patch("services.curriculum_gemini_review._save_review") as save,
            self.assertLogs("services.curriculum_gemini_review", level="WARNING"),
        ):
            task.func(*task.args)

        save.assert_called_once_with(
            "teacher-1",
            "plan-1",
            None,
            "failed",
            error_code="document_unreadable",
        )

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
            result = _request_assessment(
                "secret-key",
                7,
                "Математик",
                "Ээлжит хичээлийн текст",
                "curriculum",
                "lesson",
                [
                    {"label": "Төлөвлөгөө", "text": "Жилийн төлөвлөгөөний текст"},
                    {"label": "Нэгж хөтөлбөр", "text": "Нэгжийн агуулга"},
                ],
                [],
            )

        self.assertEqual(result.status, "aligned")
        args, kwargs = post.call_args
        self.assertNotIn("secret-key", args[0])
        self.assertEqual(kwargs["headers"]["x-goog-api-key"], "secret-key")
        self.assertIn("responseJsonSchema", kwargs["json"]["generationConfig"])
        self.assertNotIn("temperature", kwargs["json"]["generationConfig"])
        self.assertEqual(
            kwargs["json"]["generationConfig"]["responseJsonSchema"]["type"],
            "object",
        )
        prompt = kwargs["json"]["contents"][0]["parts"][0]["text"]
        self.assertIn("Анги: 7", prompt)
        self.assertIn("Хичээл: Математик", prompt)
        self.assertIn("Монгол Улсын тухайн ангийн албан ёсны суралцахуйн зорилт", prompt)
        self.assertIn("үндэсний сургалтын хөтөлбөртэй", prompt)
        self.assertIn("Монгол Улсын албан ёсны зорилт эсвэл хөтөлбөрийн нарийн томьёололд эргэлзэж байвал", prompt)
        self.assertIn("Материалын төрөл: Ээлжит хөтөлбөр", prompt)
        self.assertNotIn("Зорилтот чадвар", prompt)
        self.assertIn("Жилийн төлөвлөгөөний текст", prompt)
        self.assertIn("Нэгжийн агуулга", prompt)
        self.assertIn("Ээлжит хичээлийн текст", prompt)

    def test_missing_required_reference_prevents_an_aligned_ai_result(self):
        response = SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {
                "candidates": [{
                    "content": {
                        "parts": [{
                            "text": '{"status":"aligned","summary":"Бүх зүйл нийцсэн","evidence":[],"confidence":0.95}'
                        }]
                    }
                }]
            },
        )
        with patch("services.curriculum_gemini_review.httpx.post", return_value=response):
            result = _request_assessment(
                "secret-key",
                7,
                "Математик",
                "Ээлжит хичээлийн текст",
                "curriculum",
                "lesson",
                [],
                ["Нэгж хөтөлбөр"],
            )

        self.assertEqual(result.status, "needs_review")
        self.assertIn("Нэгж хөтөлбөр", result.summary)

    def test_plan_review_uses_gemini_national_curriculum_knowledge_without_uploaded_objectives(self):
        response = SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {
                "candidates": [{
                    "content": {
                        "parts": [{
                            "text": '{"status":"aligned","summary":"Төлөвлөгөөний бүтэц, агуулга нийцсэн","evidence":[],"confidence":0.8}'
                        }]
                    }
                }]
            },
        )
        with patch("services.curriculum_gemini_review.httpx.post", return_value=response) as post:
            result = _request_assessment(
                "secret-key",
                7,
                "Математик",
                "Төлөвлөгөөний агуулга",
                "plan",
                None,
                [],
                [],
            )

        self.assertEqual(result.status, "aligned")
        prompt = post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"]
        self.assertIn("Төлөвлөгөөг Gemini-р шууд үнэлж", prompt)
        self.assertIn("Монгол Улсын тухайн ангийн албан ёсны суралцахуйн зорилт", prompt)
        self.assertIn("үндэсний сургалтын хөтөлбөртэй нийцлийг шалга", prompt)
        self.assertNotIn("Суралцахуйн зорилтын текст", prompt)
        self.assertIn("Төлөвлөгөөг дангаар нь үнэлнэ; өөрийн төлөвлөгөө, нэгж хөтөлбөр шаардахгүй.", prompt)

    def test_submitted_curriculum_review_receives_reference_material_context(self):
        assessment = AlignmentAssessment(
            status="aligned",
            summary="Нийцсэн",
            evidence=["Зорилго, үнэлгээ нь төлөвлөгөөтэй тохирч байна."],
            confidence=0.8,
        )
        with (
            patch("services.curriculum_gemini_review.curriculum_ai_enabled", return_value=True),
            patch("services.curriculum_gemini_review.mock_data_enabled", return_value=False),
            patch("services.curriculum_gemini_review.resolve_teacher_gemini_manager_id", return_value="manager-1"),
            patch("services.curriculum_gemini_review.get_manager_gemini_api_key", return_value="gemini-key"),
            patch("services.curriculum_gemini_review._request_assessment", return_value=assessment) as request,
            patch("services.curriculum_gemini_review._save_review") as save,
        ):
            review_submitted_plan(
                "teacher-1",
                "plan-1",
                7,
                "Математик",
                "Нэгжийн текст",
                "curriculum",
                "unit",
                [{"label": "Төлөвлөгөө", "text": "Төлөвлөгөөний текст"}],
                [],
            )

        request.assert_called_once_with(
            "gemini-key",
            7,
            "Математик",
            "Нэгжийн текст",
            "curriculum",
            "unit",
            [{"label": "Төлөвлөгөө", "text": "Төлөвлөгөөний текст"}],
            [],
        )
        save.assert_called_once_with(
            "teacher-1",
            "plan-1",
            "manager-1",
            "aligned",
            assessment.model_dump(),
        )

    def test_records_safe_provider_error_detail_for_failed_review(self):
        response = httpx.Response(
            400,
            json={"error": {"message": "Invalid value for responseJsonSchema."}},
            request=httpx.Request("POST", "https://generativelanguage.googleapis.com"),
        )
        error = httpx.HTTPStatusError("Bad request", request=response.request, response=response)
        with (
            patch("services.curriculum_gemini_review.curriculum_ai_enabled", return_value=True),
            patch("services.curriculum_gemini_review.mock_data_enabled", return_value=False),
            patch("services.curriculum_gemini_review.resolve_teacher_gemini_manager_id", return_value="manager-1"),
            patch("services.curriculum_gemini_review.get_manager_gemini_api_key", return_value="gemini-key"),
            patch("services.curriculum_gemini_review._request_assessment", side_effect=error),
            patch("services.curriculum_gemini_review._save_review") as save,
            self.assertLogs("services.curriculum_gemini_review", level="WARNING"),
        ):
            review_submitted_plan("teacher-1", "plan-1", 7, "Математик", "Төлөвлөгөөний текст")

        save.assert_called_once_with(
            "teacher-1",
            "plan-1",
            "manager-1",
            "failed",
            {"error_detail": "Invalid value for responseJsonSchema."},
            error_code="http_400",
        )

    def test_classifies_unsupported_location_provider_error(self):
        response = httpx.Response(
            400,
            json={"error": {"message": "User location is not supported for the API use."}},
            request=httpx.Request("POST", "https://generativelanguage.googleapis.com"),
        )
        error = httpx.HTTPStatusError("Bad request", request=response.request, response=response)
        with (
            patch("services.curriculum_gemini_review.curriculum_ai_enabled", return_value=True),
            patch("services.curriculum_gemini_review.mock_data_enabled", return_value=False),
            patch("services.curriculum_gemini_review.resolve_teacher_gemini_manager_id", return_value="manager-1"),
            patch("services.curriculum_gemini_review.get_manager_gemini_api_key", return_value="gemini-key"),
            patch("services.curriculum_gemini_review._request_assessment", side_effect=error),
            patch("services.curriculum_gemini_review._save_review") as save,
            self.assertLogs("services.curriculum_gemini_review", level="WARNING"),
        ):
            review_submitted_plan("teacher-1", "plan-1", 7, "Математик", "Төлөвлөгөөний текст")

        save.assert_called_once_with(
            "teacher-1",
            "plan-1",
            "manager-1",
            "failed",
            {"error_detail": "User location is not supported for the API use."},
            error_code="location_unsupported",
        )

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
