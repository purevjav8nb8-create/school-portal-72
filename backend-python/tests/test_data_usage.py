import asyncio
import unittest
from datetime import datetime
from unittest.mock import patch

import httpx

from services.data_usage import _api_error_detail, _number, _render


class DataUsageTests(unittest.TestCase):
    def test_number_parses_numeric_string_values(self):
        self.assertEqual(_number("12.5"), 12.5)
        self.assertEqual(_number(" 4 "), 4.0)
        self.assertIsNone(_number(True))
        self.assertIsNone(_number("not-a-number"))
        self.assertIsNone(_number("Infinity"))

    def test_api_error_detail_extracts_provider_message(self):
        response = httpx.Response(400, json={"error": {"message": "Invalid resource ID"}})
        self.assertEqual(_api_error_detail(response), ": Invalid resource ID")

    def test_render_loads_month_to_date_bandwidth_once_per_day(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                if request.url.path.endswith("/metrics/memory"):
                    return httpx.Response(200, json=[
                        {
                            "unit": "MB",
                            "values": [
                                {"timestamp": "2026-11-01T00:00:00Z", "value": 256},
                                {"timestamp": "2026-11-02T00:00:00Z", "value": 128},
                            ],
                        },
                    ])
                return httpx.Response(200, json=[
                    {
                        "unit": "GB",
                        "values": [
                            {"timestamp": "2026-11-01T00:00:00Z", "value": 1.25},
                            {"timestamp": "2026-11-02T00:00:00Z", "value": 2.0},
                        ],
                    },
                ])

            with patch.dict("os.environ", {
                "RENDER_API_KEY": "test-key",
                "RENDER_RESOURCE_ID": "srv-test,srv-test-two",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _render(client)

            self.assertEqual(result["status"], "connected")
            self.assertEqual(len(requests), 2)
            bandwidth_request = next(request for request in requests if request.url.path.endswith("/metrics/bandwidth"))
            self.assertEqual(bandwidth_request.url.params["resolutionSeconds"], "86400")
            self.assertEqual(bandwidth_request.url.params["resource"], "srv-test,srv-test-two")
            self.assertTrue(bandwidth_request.url.params["startTime"].endswith("Z"))
            self.assertTrue(bandwidth_request.url.params["endTime"].endswith("Z"))
            start = datetime.fromisoformat(bandwidth_request.url.params["startTime"])
            self.assertEqual(start.day, 1)
            self.assertEqual(start.hour, 0)
            bandwidth = next(metric for metric in result["metrics"] if metric["name"] == "Сарын траффик")
            self.assertEqual(bandwidth["total"], 3.25)
            self.assertEqual(bandwidth["limit"], 100.0)
            self.assertEqual(
                [point["value"] for point in bandwidth["points"]],
                [1.25, 3.25],
            )
            self.assertEqual(bandwidth["points"][-1]["value"], 3.25)
            memory = next(metric for metric in result["metrics"] if metric["name"] == "Санах ой")
            self.assertEqual(memory["total"], 128)
            self.assertEqual(
                [point["value"] for point in memory["points"]],
                [256, 128],
            )
            self.assertEqual(memory["limit"], 1024.0)
            self.assertIn("Render Metrics API", result["message"])

        asyncio.run(run_test())

    def test_render_invalid_response_returns_error_status(self):
        async def run_test():
            async def handler(_request):
                return httpx.Response(200, json={"unexpected": "shape"})

            with patch.dict("os.environ", {
                "RENDER_API_KEY": "test-key",
                "RENDER_RESOURCE_ID": "srv-test",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _render(client)

            self.assertEqual(result["status"], "error")
            self.assertIn("буруу форматтай", result["message"])

        asyncio.run(run_test())

    def test_render_empty_metric_values_return_no_data(self):
        async def run_test():
            async def handler(_request):
                return httpx.Response(200, json=[{"unit": "GB", "values": []}])

            with patch.dict("os.environ", {
                "RENDER_API_KEY": "test-key",
                "RENDER_RESOURCE_ID": "srv-test",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _render(client)

            self.assertEqual(result["status"], "no_data")
            self.assertEqual(result["metrics"], [])

        asyncio.run(run_test())

    def test_render_converts_bandwidth_megabytes_to_gigabytes(self):
        async def run_test():
            async def handler(request):
                return httpx.Response(200, json=[{
                    "unit": "MB",
                    "values": [{"timestamp": "2026-11-01T00:00:00Z", "value": 57.03}],
                }])

            with patch.dict("os.environ", {
                "RENDER_API_KEY": "test-key",
                "RENDER_RESOURCE_ID": "srv-test",
            }):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await _render(client)

            bandwidth = next(metric for metric in result["metrics"] if metric["name"] == "Сарын траффик")
            self.assertAlmostEqual(bandwidth["total"], 0.05703)
            self.assertEqual(bandwidth["unit"], "GB")
            self.assertEqual(bandwidth["limit"], 100.0)

        asyncio.run(run_test())


if __name__ == "__main__":
    unittest.main()
