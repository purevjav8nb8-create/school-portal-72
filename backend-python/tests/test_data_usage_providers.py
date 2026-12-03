import asyncio
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import httpx

from services.data_usage import _cloudinary, _supabase, get_provider_usage


class DataUsageProviderTests(unittest.TestCase):
    def test_cloudinary_requests_only_supported_past_dates(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                return httpx.Response(200, json={
                    "storage": {"usage": 0, "limit": 1_000_000_000},
                    "bandwidth": {"usage": 0, "limit": 1_000_000_000},
                    "transformations": {"usage": 0, "limit": 100},
                })

            with patch.dict(os.environ, {
                "CLOUDINARY_CLOUD_NAME": "test-cloud",
                "CLOUDINARY_API_KEY": "test-key",
                "CLOUDINARY_API_SECRET": "test-secret",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _cloudinary(client)

            self.assertEqual(result["status"], "connected")
            dated_requests = [request for request in requests if "date" in request.url.params]
            self.assertEqual(len(dated_requests), 7)
            self.assertTrue(all(
                request.url.params["date"] < datetime.now(timezone.utc).date().isoformat()
                for request in dated_requests
            ))

        asyncio.run(run_test())

    def test_cloudinary_usage_includes_plan_limit(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                usage = {
                    "credits": {"usage": 8.5, "limit": 25},
                    "storage": {"usage": 2_000_000_000, "used_percent": 20},
                    "bandwidth": {"usage": 3_000_000_000, "used_percent": 15},
                    "transformations": {"usage": 4, "used_percent": 4},
                }
                if "date" in request.url.params:
                    usage = {
                        key: {"usage": value["usage"]}
                        for key, value in usage.items()
                    }
                return httpx.Response(200, json=usage)

            with patch.dict(os.environ, {
                "CLOUDINARY_CLOUD_NAME": "test-cloud",
                "CLOUDINARY_API_KEY": "test-key",
                "CLOUDINARY_API_SECRET": "test-secret",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _cloudinary(client)

            credits = next(metric for metric in result["metrics"] if metric["name"] == "Сарын кредит")
            storage = next(metric for metric in result["metrics"] if metric["name"] == "Хадгалалт")
            bandwidth = next(metric for metric in result["metrics"] if metric["name"] == "Траффик")
            transformations = next(metric for metric in result["metrics"] if metric["name"] == "Хөрвүүлэлт")
            self.assertEqual(credits["total"], 8.5)
            self.assertEqual(credits["limit"], 25)
            self.assertEqual(storage["points"][-1]["value"], 2.0)
            self.assertEqual(storage["total"], 2.0)
            self.assertEqual(storage["limit"], 10.0)
            self.assertEqual(bandwidth["total"], 3.0)
            self.assertEqual(bandwidth["limit"], 20.0)
            self.assertEqual(transformations["total"], 4)
            self.assertEqual(transformations["limit"], 100)
            self.assertTrue(any("date" not in request.url.params for request in requests))

        asyncio.run(run_test())

    def test_supabase_database_and_storage_rpc_limits(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                if request.url.path.endswith("/rpc/get_usage_sizes"):
                    return httpx.Response(200, json={
                        "database_size_mb": 123.5,
                        "storage_size_mb": 256,
                    })
                return httpx.Response(200, json={
                    "result": [{
                        "timestamp": "2026-11-12T00:00:00Z",
                        "total_rest_requests": 4,
                        "total_auth_requests": 10,
                        "total_realtime_requests": 2,
                        "total_storage_requests": 1,
                    }],
                })

            with patch.dict(os.environ, {
                "SUPABASE_URL": "https://project-test.supabase.co",
                "SUPABASE_SERVICE_ROLE_KEY": "test-service-key",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _supabase(client)

            self.assertEqual(result["status"], "connected")
            database = next(metric for metric in result["metrics"] if metric["name"] == "Өгөгдлийн сан")
            storage = next(metric for metric in result["metrics"] if metric["name"] == "File Storage")
            self.assertEqual(database["total"], 123.5)
            self.assertEqual(database["limit"], 500.0)
            self.assertEqual(storage["total"], 256)
            self.assertEqual(storage["limit"], 1024.0)
            self.assertEqual(len(requests), 1)
            self.assertTrue(requests[0].url.path.endswith("/rpc/get_usage_sizes"))

        asyncio.run(run_test())

    def test_provider_usage_does_not_add_duplicate_vercel_card(self):
        async def run_test():
            with patch.dict(os.environ, {}, clear=True):
                providers = await get_provider_usage()

            self.assertEqual(
                [provider["id"] for provider in providers],
                ["cloudinary", "supabase", "render"],
            )

        asyncio.run(run_test())


if __name__ == "__main__":
    unittest.main()
