import hashlib
import os
import random
import unittest
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch
from zipfile import ZIP_STORED, ZipFile

import pymupdf
from fastapi import HTTPException
from PIL import Image

from routers.files import (
    UPLOAD_FOLDER,
    _compress_office_file,
    _compress_pdf,
    get_cloudinary_upload_signature,
    preview_docx,
    preview_xlsx,
)


class CloudinaryUploadSignatureTests(unittest.TestCase):
    def test_returns_server_signed_upload_params_without_exposing_secret(self):
        user = SimpleNamespace(app_metadata={"role": "manager"}, email="manager@moes.edu.mn")
        secret = "test-secret"
        timestamp = 1_800_000_000
        expected = hashlib.sha1(
            f"folder={UPLOAD_FOLDER}&timestamp={timestamp}{secret}".encode("utf-8"),
        ).hexdigest()

        with (
            patch.dict(os.environ, {
                "CLOUDINARY_CLOUD_NAME": "test-cloud",
                "CLOUDINARY_API_KEY": "test-key",
                "CLOUDINARY_API_SECRET": secret,
            }, clear=True),
            patch("routers.files.get_authenticated_user", return_value=user),
            patch("routers.files.time.time", return_value=timestamp),
        ):
            result = get_cloudinary_upload_signature("Bearer token")

        self.assertEqual(result["signature"], expected)
        self.assertEqual(result["folder"], UPLOAD_FOLDER)
        self.assertEqual(result["cloud_name"], "test-cloud")
        self.assertEqual(result["api_key"], "test-key")
        self.assertNotIn(secret, result.values())

    def test_rejects_non_portal_users(self):
        user = SimpleNamespace(app_metadata={"role": "parent"}, email="parent@example.com")
        with patch("routers.files.get_authenticated_user", return_value=user):
            with self.assertRaises(HTTPException) as raised:
                get_cloudinary_upload_signature("Bearer token")

        self.assertEqual(raised.exception.status_code, 403)

    def test_reports_missing_cloudinary_server_configuration(self):
        user = SimpleNamespace(app_metadata={"role": "manager"}, email="manager@moes.edu.mn")
        with (
            patch.dict(os.environ, {}, clear=True),
            patch("routers.files.get_authenticated_user", return_value=user),
        ):
            with self.assertRaises(HTTPException) as raised:
                get_cloudinary_upload_signature("Bearer token")

        self.assertEqual(raised.exception.status_code, 503)


class FileCompressionTests(unittest.TestCase):
    def test_compresses_large_pdf_images_and_keeps_searchable_text(self):
        rng = random.Random(12)
        pixels = bytes(rng.randrange(256) for _ in range(1200 * 1600 * 3))
        image = Image.frombytes("RGB", (1200, 1600), pixels)
        jpeg = BytesIO()
        image.save(jpeg, format="JPEG", quality=95)

        document = pymupdf.open()
        page = document.new_page(width=612, height=792)
        page.insert_image(page.rect, stream=jpeg.getvalue())
        page.insert_text((36, 36), "Searchable document text")
        original = BytesIO()
        document.save(original, garbage=4, deflate=True)
        document.close()

        compressed = _compress_pdf(original.getvalue())

        self.assertLess(len(compressed), len(original.getvalue()))
        with pymupdf.open(stream=compressed, filetype="pdf") as result:
            self.assertIn("Searchable document text", result[0].get_text())

    def test_does_not_increase_pdf_size(self):
        document = pymupdf.open()
        document.new_page().insert_text((36, 36), "Plain text")
        original = BytesIO()
        document.save(original, garbage=4, deflate=True)
        document.close()

        compressed = _compress_pdf(original.getvalue())

        self.assertLessEqual(len(compressed), len(original.getvalue()))

    def test_compresses_office_archive_without_changing_contents(self):
        content = b"Repeated office document content " * 20000
        original = BytesIO()
        with ZipFile(original, "w", ZIP_STORED) as archive:
            archive.writestr("word/document.xml", content)

        compressed = _compress_office_file(original.getvalue())

        self.assertLess(len(compressed), len(original.getvalue()))
        with ZipFile(BytesIO(compressed)) as archive:
            self.assertEqual(archive.read("word/document.xml"), content)


class XlsxPreviewTests(unittest.TestCase):
    def test_returns_selected_sheet_page(self):
        sheets = [{
            "name": "Sheet1",
            "rows": [["header"], ["first"], ["second"]],
            "column_widths": [12],
            "row_heights": [None, 18, 18],
            "row_numbers": [1, 2, 3],
            "cell_style_ids": [[0], [1], [1]],
            "styles": {"0": {}, "1": {}},
            "merged_cells": [],
        }]
        with (
            patch("routers.files.get_authenticated_user"),
            patch("routers.files.read_xlsx", return_value=(sheets, "")),
        ):
            result = preview_xlsx(
                url="https://res.cloudinary.com/test/raw/upload/example.xlsx",
                sheet=0,
                offset=1,
                limit=1,
                authorization="Bearer token",
            )

        self.assertEqual(result["document_name"], "example.xlsx")
        self.assertEqual(result["rows"], [["first"]])
        self.assertEqual(result["sheets"][0]["row_count"], 3)
        self.assertEqual(result["sheets"][0]["cell_style_ids"], [[1]])

    def test_rejects_non_xlsx(self):
        with (
            patch("routers.files.get_authenticated_user"),
            patch("routers.files.read_xlsx") as read_workbook,
        ):
            with self.assertRaises(HTTPException) as raised:
                preview_xlsx(
                    url="https://res.cloudinary.com/test/raw/upload/example.pdf",
                    authorization="Bearer token",
                )

        self.assertEqual(raised.exception.status_code, 422)
        read_workbook.assert_not_called()


class DocxPreviewTests(unittest.TestCase):
    def test_serves_cloudinary_docx_for_local_preview(self):
        url = "https://res.cloudinary.com/test/raw/upload/example.docx"
        with patch("routers.files.get_authenticated_user"):
            with patch("routers.files._download_cloudinary_asset", return_value=b"docx") as download:
                response = preview_docx(url=url, authorization="Bearer token")

        self.assertEqual(response.media_type, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
        self.assertIn("example.docx", response.headers["content-disposition"])
        download.assert_called_once_with(url, "docx")

    def test_rejects_legacy_doc_for_preview(self):
        with (
            patch("routers.files.get_authenticated_user"),
            patch("routers.files._download_cloudinary_asset") as download,
        ):
            with self.assertRaises(HTTPException) as raised:
                preview_docx(
                    url="https://res.cloudinary.com/test/raw/upload/example.doc",
                    authorization="Bearer token",
                )

        self.assertEqual(raised.exception.status_code, 422)
        download.assert_not_called()


if __name__ == "__main__":
    unittest.main()
