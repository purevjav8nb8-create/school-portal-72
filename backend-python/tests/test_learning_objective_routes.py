import unittest
from unittest.mock import patch

from routers.teachers_learning_objectives import get_learning_objectives_for_review


class LearningObjectiveRouteTests(unittest.TestCase):
    def test_list_response_includes_source_url_for_download(self):
        record = {
            "id": "objective-1",
            "grade": 7,
            "subject": "Математик",
            "document_url": "https://res.cloudinary.com/test/raw/upload/objectives.xlsx",
            "document_name": "objectives.xlsx",
            "uploaded_at": "2026-12-03T00:00:00Z",
        }
        with (
            patch("routers.teachers_learning_objectives.require_admin"),
            patch("routers.teachers_learning_objectives.list_learning_objectives", return_value=[record]),
        ):
            result = get_learning_objectives_for_review()

        self.assertEqual(result[0]["document_url"], record["document_url"])


if __name__ == "__main__":
    unittest.main()
