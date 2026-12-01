from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

def create_schedule_template(academic_year: str | None = None) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Хуваарь"
    sheet["A1"] = "БАГШИЙН ХИЧЭЭЛИЙН ХУВААРЬ"
    sheet["A2"] = "Нэг багшийн нэг хичээлийг нэг мөрөнд байрлуулна. Даваа-Баасан гарагийн 1-14-р цагийн нүдэнд анги, бүлгийг оруулна."
    if academic_year:
        sheet["A3"] = f"Хичээлийн жил: {academic_year}"
    day_starts = [8, 22, 36, 50, 64]
    weekday_names = ["Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан"]
    sheet["B5"] = "№"
    sheet["C5"] = "Мэргэжил"
    sheet["D5"] = "Багш нарын нэр"
    sheet["G5"] = "Даасан анги"
    for start, weekday_name in zip(day_starts, weekday_names):
        sheet.cell(row=5, column=start, value=weekday_name)
        sheet.merge_cells(start_row=6, start_column=start, end_row=6, end_column=start + 6)
        sheet.merge_cells(start_row=6, start_column=start + 7, end_row=6, end_column=start + 13)
        sheet.cell(row=6, column=start, value="I ээлж")
        sheet.cell(row=6, column=start + 7, value="II ээлж")
        for period in range(1, 15):
            display_period = period if period <= 7 else period - 7
            sheet.cell(row=7, column=start + period - 1, value=display_period)
    for column in range(1, 78):
        sheet.cell(row=5, column=column).font = Font(bold=True)
        sheet.cell(row=7, column=column).font = Font(bold=True)
    sheet.freeze_panes = "H8"
    for column in range(1, 78):
        sheet.column_dimensions[get_column_letter(column)].width = 6
    sheet.column_dimensions["B"].width = 5
    sheet.column_dimensions["C"].width = 22
    sheet.column_dimensions["D"].width = 22
    sheet.column_dimensions["G"].width = 14
    sheet.row_dimensions[5].height = 24
    sheet.row_dimensions[7].height = 22

    guide = workbook.create_sheet("Заавар")
    guide.append(["БАГАНА", "УТГА"])
    guide.append(["Мэргэжил", "Заах хичээлийн нэр."])
    guide.append(["Багш нарын нэр", "Системд бүртгэлтэй овог, нэртэй тааруулах нэр."])
    guide.append(["Даасан анги", "Жишээ: 6А. Нэг багш олон даасан анги байж болно."])
    guide.append(["Гарагууд", "Даваа, Мягмар, Лхагва, Пүрэв, Баасан тус тусын 14 цагийн баганад анги, бүлгийг оруулна."])
    guide.append(["Анги, бүлэг", "Жишээ: 6А, 7БА, 10Г. Нэг багш нэг цагт давхар хуваарьтай байж болохгүй."])
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()
