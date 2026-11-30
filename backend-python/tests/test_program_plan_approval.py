import unittest
from io import BytesIO
from unittest.mock import patch

import pymupdf
from PIL import Image, ImageDraw

from services.program_plan_approval import (
    _approval_image_rect,
    _remove_light_background,
    create_approval_composite,
    create_approved_pdf,
)


def _ink_image(color: tuple[int, int, int]) -> bytes:
    image = Image.new("RGB", (512, 512), "white")
    ImageDraw.Draw(image).rectangle((180, 180, 330, 330), fill=color)
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


class ProgramPlanApprovalTests(unittest.TestCase):
    def test_approval_image_covers_dotted_line_at_four_by_two_centimeters(self):
        words = [
            (235, 10, 310, 20, "................", 0, 0, 0),
            (315, 10, 365, 20, "Б.Одончимэг", 0, 0, 1),
        ]

        rect = _approval_image_rect(
            words,
            [pymupdf.Rect(100, 10, 140, 20)],
            [pymupdf.Rect(145, 10, 190, 20)],
            [pymupdf.Rect(195, 10, 230, 20)],
        )

        self.assertIsNotNone(rect)
        self.assertAlmostEqual(rect.width, 8 * 72 / 2.54)
        self.assertAlmostEqual(rect.height, 4 * 72 / 2.54)
        self.assertAlmostEqual((rect.x0 + rect.x1) / 2, 272.5)
        self.assertAlmostEqual((rect.y0 + rect.y1) / 2, 15)

    def test_approval_image_uses_gap_before_manager_name_when_no_dotted_line(self):
        words = [
            (270, 10, 320, 20, "Г.Бат", 0, 0, 0),
        ]

        rect = _approval_image_rect(
            words,
            [pymupdf.Rect(100, 10, 140, 20)],
            [pymupdf.Rect(145, 10, 190, 20)],
            [pymupdf.Rect(195, 10, 230, 20)],
        )

        self.assertIsNotNone(rect)
        self.assertAlmostEqual((rect.x0 + rect.x1) / 2, 250)

    def test_approval_image_is_skipped_when_manager_header_is_absent(self):
        rect = _approval_image_rect(
            [],
            [pymupdf.Rect(100, 10, 140, 20)],
            [],
            [],
        )

        self.assertIsNone(rect)

    def test_approved_pdf_marks_each_page_with_a_manager_approval_header(self):
        class Page:
            rect = pymupdf.Rect(0, 0, 600, 800)

            def __init__(self, has_header):
                self.has_header = has_header
                self.inserted_rects = []

            def search_for(self, text, clip):
                if not self.has_header:
                    return []
                positions = {
                    "Батлав": None,
                    "БАТЛАВ": pymupdf.Rect(350, 50, 385, 60),
                    "Баталсан": None,
                    "БАТАЛСАН": None,
                    "Сургалтын": None,
                    "СУРГАЛТЫН": pymupdf.Rect(390, 50, 440, 60),
                    "менежер": None,
                    "МЕНЕЖЕР": pymupdf.Rect(445, 50, 485, 60),
                }
                rect = positions[text]
                return [rect] if rect else []

            def get_text(self, _kind, clip):
                return [
                    (486, 50, 510, 60, "..........", 0, 0, 0),
                    (515, 50, 550, 60, "Г.Бат", 0, 0, 1),
                ]

            def insert_image(self, rect, **_kwargs):
                self.inserted_rects.append(rect)

        class PdfDocument:
            def __init__(self):
                self.pages = [Page(True), Page(False), Page(True)]
                self.page_count = len(self.pages)

            def __iter__(self):
                return iter(self.pages)

            def save(self, output, **_kwargs):
                output.write(b"approved pdf")

            def close(self):
                pass

        class CompositeDocument:
            def __getitem__(self, _index):
                return self

            def get_pixmap(self, **_kwargs):
                return object()

            def close(self):
                pass

        pdf_document = PdfDocument()
        with (
            patch(
                "services.program_plan_approval._download_cloudinary_asset",
                side_effect=[b"pdf", b"composite"],
            ),
            patch(
                "services.program_plan_approval.pymupdf.open",
                side_effect=[pdf_document, CompositeDocument()],
            ),
        ):
            result = create_approved_pdf("document", "composite")

        self.assertEqual(result, b"approved pdf")
        self.assertEqual([len(page.inserted_rects) for page in pdf_document.pages], [1, 0, 1])

    def test_background_removal_is_vectorized_and_respects_alpha_cutoff(self):
        image = Image.new("RGBA", (4, 1))
        image.putdata([
            (255, 255, 255, 255),
            (255, 0, 0, 255),
            (255, 200, 200, 128),
            (255, 225, 225, 255),
        ])
        source = BytesIO()
        image.save(source, format="PNG")

        with Image.open(BytesIO(_remove_light_background(source.getvalue()))) as result:
            pixels = list(result.getdata())

        self.assertEqual(pixels[0][3], 0)
        self.assertEqual(pixels[1], (255, 0, 0, 255))
        self.assertEqual(pixels[2], (255, 0, 0, 27))
        self.assertEqual(pixels[3][3], 0)

    def test_composite_png_is_transparent_and_places_stamp_over_signature(self):
        signature = Image.new("RGB", (512, 512), "white")
        ImageDraw.Draw(signature).line((100, 400, 410, 112), fill=(0, 0, 255), width=20)
        signature_bytes = BytesIO()
        signature.save(signature_bytes, format="PNG")
        stamp = Image.new("RGB", (512, 512), "white")
        stamp_draw = ImageDraw.Draw(stamp)
        stamp_draw.rectangle((100, 100, 410, 410), outline=(255, 0, 0), width=16)
        stamp_draw.line((100, 256, 410, 256), fill=(255, 0, 0), width=10)
        stamp_bytes = BytesIO()
        stamp.save(stamp_bytes, format="PNG")
        assets = {
            "signature": signature_bytes.getvalue(),
            "stamp": stamp_bytes.getvalue(),
        }

        with patch(
            "services.program_plan_approval._download_cloudinary_asset",
            side_effect=lambda url, _: assets[url],
        ):
            content = create_approval_composite("signature", "stamp")

        with Image.open(BytesIO(content)) as composite:
            self.assertEqual(composite.mode, "RGBA")
            self.assertEqual(composite.size, (945, 472))
            self.assertEqual(composite.getpixel((0, 0))[3], 0)
            self.assertEqual(composite.getchannel("A").getbbox(), (236, 118, 708, 354))
            self.assertGreater(composite.getpixel((472, 236))[0], composite.getpixel((472, 236))[2])
            self.assertGreater(composite.getpixel((300, 320))[2], composite.getpixel((300, 320))[0])


if __name__ == "__main__":
    unittest.main()
