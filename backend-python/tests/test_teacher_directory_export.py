import unittest
from io import BytesIO

from openpyxl import load_workbook

from services.teacher_directory_export import create_teacher_directory_workbook


class TeacherDirectoryExportTests(unittest.TestCase):
    def test_workbook_contains_directory_and_unit_summary_without_credentials(self):
        workbook_file = create_teacher_directory_workbook([
            {
                "last_name": "Бат",
                "first_name": "Болормаа",
                "email": "bagsh@moes.edu.mn",
                "unit": "БАЗАН",
                "subject": "Математик",
                "password": "do-not-export",
                "esis_pass": "do-not-export",
                "medle_pass": "do-not-export",
                "moes_pass": "do-not-export",
            },
            {
                "last_name": "Дорж",
                "first_name": "Саруул",
                "email": "sar@example.edu.mn",
                "unit": "БУЗАН",
                "subject": "Физик",
            },
        ])

        workbook = load_workbook(BytesIO(workbook_file.getvalue()), data_only=False)

        self.assertEqual(workbook.sheetnames, ["Багш нар", "Нэгжийн нэгтгэл"])
        directory = workbook["Багш нар"]
        self.assertEqual(
            [cell.value for cell in directory[1]],
            ["Овог", "Нэр", "Имэйл", "Нэгж", "Заах хичээл"],
        )
        self.assertEqual(
            [cell.value for cell in directory[2]],
            ["Бат", "Болормаа", "bagsh@moes.edu.mn", "БАЗАН", "Математик"],
        )
        self.assertEqual(directory["A2"].data_type, "s")
        exported_values = [
            cell.value
            for row in directory.iter_rows()
            for cell in row
        ]
        self.assertNotIn("do-not-export", exported_values)

        summary = workbook["Нэгжийн нэгтгэл"]
        self.assertEqual([cell.value for cell in summary[2]], ["БАЗАН", "1"])
        self.assertEqual([cell.value for cell in summary[3]], ["БУЗАН", "1"])
        self.assertEqual([cell.value for cell in summary[4]], ["НУЗАН", "0"])

    def test_workbook_handles_empty_teacher_list(self):
        workbook = load_workbook(
            BytesIO(create_teacher_directory_workbook([]).getvalue()),
            data_only=True,
        )

        self.assertEqual(workbook["Багш нар"].max_row, 1)
        self.assertEqual(workbook["Нэгжийн нэгтгэл"].max_row, 4)

    def test_formula_like_names_are_written_as_text(self):
        workbook = load_workbook(
            BytesIO(create_teacher_directory_workbook([
                {"first_name": "=1+1"},
            ]).getvalue()),
            data_only=False,
        )

        cell = workbook["Багш нар"]["B2"]
        self.assertEqual(cell.value, "=1+1")
        self.assertEqual(cell.data_type, "s")


if __name__ == "__main__":
    unittest.main()
