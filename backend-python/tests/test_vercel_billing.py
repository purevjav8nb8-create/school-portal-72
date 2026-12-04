import asyncio
import os
import unittest
from unittest.mock import patch

import httpx

from services.vercel_billing import get_vercel_fast_data_transfer


class VercelBillingTests(unittest.TestCase):
    def test_sums_fast_data_transfer_usage_and_ignores_other_services(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                return httpx.Response(
                    200,
                    text=(
                        '{"ServiceName":"Fast Data Transfer","ConsumedQuantity":2.5,"ConsumedUnit":"GB"}\n'
                        '{"ChargeDescription":"Fast Data Transfer","ConsumedQuantity":100,"ConsumedUnit":"MB"}\n'
                        '{"ServiceName":"Edge Requests","ConsumedQuantity":900,"ConsumedUnit":"GB"}\n'
                    ),
                )

            with patch.dict(os.environ, {
                "VERCEL_TOKEN": "vercel-token",
                "VERCEL_TEAM_ID": "team_123",
            }, clear=True):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await get_vercel_fast_data_transfer(client)

            self.assertEqual(len(requests), 1)
            self.assertEqual(requests[0].url.path, "/v1/billing/charges")
            self.assertEqual(requests[0].url.params["teamId"], "team_123")
            self.assertEqual(requests[0].headers["Authorization"], "Bearer vercel-token")
            self.assertEqual(result["status"], "connected")
            self.assertAlmostEqual(result["fast_data_transfer_gb"], 2.6)
            self.assertIsNotNone(result["updated_at"])

        asyncio.run(run_test())

    def test_missing_token_is_reported_without_request(self):
        async def run_test():
            with patch.dict(os.environ, {}, clear=True):
                async with httpx.AsyncClient() as client:
                    result = await get_vercel_fast_data_transfer(client)

            self.assertEqual(result["status"], "not_configured")
            self.assertIsNone(result["fast_data_transfer_gb"])
            self.assertIn("VERCEL_TOKEN", result["message"])

        asyncio.run(run_test())

    def test_team_slug_is_sent_as_slug(self):
        async def run_test():
            requests = []

            async def handler(request):
                requests.append(request)
                return httpx.Response(200, text="")

            with patch.dict(os.environ, {
                "VERCEL_TOKEN": "vercel-token",
                "VERCEL_TEAM_ID": "school-team",
            }, clear=True):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await get_vercel_fast_data_transfer(client)

            self.assertEqual(len(requests), 1)
            self.assertEqual(requests[0].url.params["slug"], "school-team")
            self.assertNotIn("teamId", requests[0].url.params)
            self.assertEqual(result["status"], "no_data")

        asyncio.run(run_test())

    def test_not_found_error_reports_undocumented_cause_and_required_team_roles(self):
        async def run_test():
            async def handler(request):
                return httpx.Response(
                    404,
                    json={"error": {"code": "billing_unavailable", "message": "Billing is unavailable"}},
                    headers={"x-vercel-id": "sfo1::request-123"},
                )

            with patch.dict(os.environ, {
                "VERCEL_TOKEN": "vercel-token",
                "VERCEL_TEAM_ID": "team_missing",
            }, clear=True):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await get_vercel_fast_data_transfer(client)

            self.assertEqual(result["status"], "error")
            self.assertIn("404", result["message"])
            self.assertIn("team_missing", result["message"])
            self.assertIn("шалтгааныг тодорхойлоогүй", result["message"])
            self.assertIn("Billing", result["message"])
            self.assertIn("Vercel Support", result["message"])
            self.assertIn("billing_unavailable", result["message"])
            self.assertIn("Billing is unavailable", result["message"])
            self.assertIn("sfo1::request-123", result["message"])

        asyncio.run(run_test())

    def test_unknown_unit_is_reported(self):
        async def run_test():
            async def handler(request):
                return httpx.Response(
                    200,
                    text='{"ServiceName":"Fast Data Transfer","ConsumedQuantity":2,"ConsumedUnit":"requests"}',
                )

            with patch.dict(os.environ, {"VERCEL_TOKEN": "vercel-token"}, clear=True):
                async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                    result = await get_vercel_fast_data_transfer(client)

            self.assertEqual(result["status"], "error")
            self.assertIsNone(result["fast_data_transfer_gb"])
            self.assertIn("нэгж дэмжигдэхгүй", result["message"])

        asyncio.run(run_test())
