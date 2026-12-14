import os
import unittest
from io import BytesIO
from unittest.mock import patch
from unittest.mock import patch

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

from services.curriculum_alignment import (
    assess_alignment,
    assess_plan_alignment,
    curriculum_ai_enabled,
    curriculum_alignment_enabled,
    normalize_subject,
    read_xlsx,
)


class CurriculumAlignmentTests(unittest.TestCase):
    def test_alignment_feature_flag_is_off_by_default_and_can_be_enabled(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(curriculum_alignment_enabled())
        with patch.dict(os.environ, {"CURRICULUM_ALIGNMENT_ENABLED": "true"}, clear=True):
            self.assertTrue(curriculum_alignment_enabled())

    def test_ai_review_is_controlled_independently_from_legacy_alignment(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertTrue(curriculum_ai_enabled())
            self.assertFalse(curriculum_alignment_enabled())
        with patch.dict(os.environ, {
            "CURRICULUM_AI_ENABLED": "false",
        }, clear=True):
            self.assertFalse(curriculum_ai_enabled())
        with patch.dict(os.environ, {
            "CURRICULUM_AI_ENABLED": "true",
            "CURRICULUM_ALIGNMENT_ENABLED": "false",
        }, clear=True):
            self.assertTrue(curriculum_ai_enabled())
            self.assertFalse(curriculum_alignment_enabled())

    def test_classifies_text_overlap_and_reports_matched_terms(self):
        result = assess_alignment(
            "Сурагч тэгшитгэлийг бодож, бодлогыг шийдвэрлэнэ.",
            "Тэгшитгэл бодох бодлогыг шийдвэрлэх арга",
        )

        self.assertEqual(result["alignment_status"], "aligned")
        self.assertGreaterEqual(result["alignment_score"], 15)
        self.assertIn("тэгшитгэл", result["matched_terms"])

    def test_classifies_unrelated_text_as_misaligned(self):
        result = assess_alignment(
            "Ургамлын бүтэц, фотосинтезийн үйл явц",
            "Тэгшитгэл бодох бодлогыг шийдвэрлэх",
        )

        self.assertEqual(result["alignment_status"], "misaligned")
        self.assertEqual(result["matched_terms"], [])

    def test_distinguishes_missing_objectives_and_unreadable_plan(self):
        self.assertEqual(assess_alignment("төлөвлөгөөний текст", None)["alignment_status"], "no_objectives")
        self.assertEqual(assess_alignment("", "тэгшитгэл бодох арга")["alignment_status"], "unreadable")

    def test_plan_alignment_respects_feature_flag(self):
        self.assertEqual(
            assess_plan_alignment("тэгшитгэл бодох", "тэгшитгэл бодох арга", enabled=False),
            {"alignment_status": "disabled", "alignment_score": None, "matched_terms": []},
        )
        self.assertEqual(
            assess_plan_alignment("тэгшитгэл бодох", "тэгшитгэл бодох арга", enabled=True)["alignment_status"],
            "aligned",
        )

    def test_normalizes_subject_spacing_for_grade_subject_matching(self):
        self.assertEqual(normalize_subject("Газар зүй"), normalize_subject("Газарзүй"))

    def test_reads_rows_from_xlsx_for_preview_and_comparison(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "7-р анги"
        sheet.append(["Суралцахуйн зорилт"])
        sheet.append(["Тэгшитгэл бодох бодлогыг шийдвэрлэх"])
        output = BytesIO()
        workbook.save(output)

        with patch(
            "services.curriculum_alignment._download_cloudinary_asset",
            return_value=output.getvalue(),
        ):
            sheets, text = read_xlsx("https://res.cloudinary.com/test/raw/upload/objectives.xlsx")

        self.assertEqual(sheets[0]["name"], "7-р анги")
        self.assertEqual(sheets[0]["rows"][1][0], "Тэгшитгэл бодох бодлогыг шийдвэрлэх")
        self.assertIn("Тэгшитгэл бодох", text)

    def test_xlsx_layout_preview_preserves_blank_rows_layout_and_cell_styles(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.merge_cells("A1:C1")
        sheet.merge_cells("D4:D5")
        sheet["A1"] = "Хөтөлбөр"
        sheet["A3"] = "Нэгдүгээр мөр"
        sheet["A3"].font = Font(bold=True, color="FFFF0000")
        sheet["A3"].fill = PatternFill(fill_type="solid", fgColor="FFFFFF00")
        sheet["A3"].alignment = Alignment(horizontal="center", wrap_text=True)
        sheet.column_dimensions["A"].width = 24
        sheet.row_dimensions[1].height = 30
        output = BytesIO()
        workbook.save(output)

        with patch(
            "services.curriculum_alignment._download_cloudinary_asset",
            return_value=output.getvalue(),
        ):
            sheets, _ = read_xlsx(
                "https://res.cloudinary.com/test/raw/upload/plan.xlsx",
                include_layout=True,
            )

        self.assertEqual(len(sheets[0]["rows"]), 5)
        self.assertEqual(sheets[0]["rows"][1], ["", "", "", ""])
        self.assertEqual(sheets[0]["rows"][2][0], "Нэгдүгээр мөр")
        self.assertEqual(sheets[0]["column_widths"][0], 24)
        self.assertEqual(sheets[0]["row_heights"][0], 30)
        self.assertEqual(sheets[0]["row_numbers"], [1, 2, 3, 4, 5])
        style_id = sheets[0]["cell_style_ids"][2][0]
        self.assertEqual(sheets[0]["styles"][str(style_id)]["font"]["color"], "#FF0000")
        self.assertEqual(sheets[0]["styles"][str(style_id)]["fill"], "#FFFF00")
        self.assertTrue(sheets[0]["styles"][str(style_id)]["alignment"]["wrap_text"])
        self.assertEqual(
            sheets[0]["merged_cells"],
            [
                {"min_row": 1, "max_row": 1, "min_col": 1, "max_col": 3},
                {"min_row": 4, "max_row": 5, "min_col": 4, "max_col": 4},
            ],
        )


if __name__ == "__main__":
    unittest.main()
