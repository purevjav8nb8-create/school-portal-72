import unittest
from unittest.mock import patch

from routers.teachers_learning_objectives import get_learning_objectives_for_review, preview_learning_objective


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

    def test_preview_respects_requested_row_limit(self):
        record = {
            "id": "objective-1",
            "grade": 7,
            "subject": "Математик",
            "document_name": "objectives.xlsx",
            "sheets": [{"name": "Sheet1", "rows": [[str(row)] for row in range(10)]}],
        }
        with (
            patch("routers.teachers_learning_objectives.require_admin"),
            patch("routers.teachers_learning_objectives.get_learning_objective", return_value=record),
        ):
            result = preview_learning_objective("objective-1", sheet=0, offset=0, limit=5)

        self.assertEqual(result["limit"], 5)
        self.assertEqual(result["rows"], [["0"], ["1"], ["2"], ["3"], ["4"]])


if __name__ == "__main__":
    unittest.main()
