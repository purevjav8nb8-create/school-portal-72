from io import BytesIO
from fastapi import UploadFile
from openpyxl import Workbook
import unittest

class SchoolScheduleTestBase(unittest.TestCase):
    def _schedule_file(self, rows):
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(["Тайлбар"])
        sheet.append(["Багшийн MOES имэйл", "Анги", "Бүлэг", "Хичээл", "Гараг", "Долоо хоногийн төрөл", "Цагийн дугаар"])
        for row in rows:
            sheet.append(row)
        content = BytesIO()
        workbook.save(content)
        content.seek(0)
        return UploadFile(filename="schedule.xlsx", file=content)

    def _timetable_file(self, rows):
        workbook = Workbook()
        sheet = workbook.active
        day_starts = [8, 22, 36, 50, 64]
        for column, day in zip(day_starts, ["Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан"]):
            sheet.cell(5, column, day)
        sheet["C5"] = "Мэргэжил"
        sheet["D5"] = "Багш нарын нэр"
        sheet["G5"] = "Даасан анги"
        sheet["B5"] = "№"
        for start in day_starts:
            for period in range(14):
                sheet.cell(7, start + period, period % 7 + 1)
        for row_number, values in enumerate(rows, start=8):
            subject, name, homeroom, monday_slots, tuesday_slots = values
            sheet.cell(row_number, 2, row_number - 7)
            sheet.cell(row_number, 3, subject)
            sheet.cell(row_number, 4, name)
            sheet.cell(row_number, 7, homeroom)
            for period, class_name in monday_slots.items():
                sheet.cell(row_number, day_starts[0] + period - 1, class_name)
            for period, class_name in tuesday_slots.items():
                sheet.cell(row_number, day_starts[1] + period - 1, class_name)
        content = BytesIO()
        workbook.save(content)
        content.seek(0)
        return UploadFile(filename="schedule.xlsx", file=content)

    def _timetable_profiles(self):
        return [
            {
                "user_id": "teacher-1",
                "email": "teacher1@moes.edu.mn",
                "first_name": "Болд",
                "last_name": "Б.",
                "unit": "БУЗАН",
                "role": "teacher",
            },
            {
                "user_id": "teacher-2",
                "email": "teacher2@moes.edu.mn",
                "first_name": "Сүрэн",
                "last_name": "С.",
                "unit": "БУЗАН",
                "role": "teacher",
            },
        ]
