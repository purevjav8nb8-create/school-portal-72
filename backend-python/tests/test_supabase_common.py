import unittest
from unittest.mock import Mock

from fastapi import HTTPException

from services.supabase_common import execute_supabase_query, require_supabase


class SupabaseCommonTests(unittest.TestCase):
    def test_require_supabase_rejects_missing_client(self):
        with self.assertRaises(HTTPException) as raised:
            require_supabase(None)

        self.assertEqual(raised.exception.status_code, 503)

    def test_execute_supabase_query_returns_result(self):
        result = object()
        query = Mock()
        query.execute.return_value = result

        self.assertIs(execute_supabase_query(query, "failed"), result)

    def test_execute_supabase_query_preserves_http_errors(self):
        error = HTTPException(status_code=409, detail="conflict")
        query = Mock()
        query.execute.side_effect = error

        with self.assertRaises(HTTPException) as raised:
            execute_supabase_query(query, "failed")

        self.assertIs(raised.exception, error)

    def test_execute_supabase_query_wraps_unexpected_errors(self):
        query = Mock()
        query.execute.side_effect = RuntimeError("internal detail")

        with self.assertRaises(HTTPException) as raised:
            execute_supabase_query(query, "friendly failure")

        self.assertEqual(raised.exception.status_code, 503)
        self.assertEqual(raised.exception.detail, "friendly failure")


if __name__ == "__main__":
    unittest.main()
