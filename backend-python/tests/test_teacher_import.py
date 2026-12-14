import unittest
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import UploadFile

from services.teacher_import import import_teacher_file


class TeacherImportTests(unittest.TestCase):
    def test_bulk_import_processes_rows_in_bounded_workers(self):
        content = (
            "first_name,last_name,email,unit,subject\n"
            + "\n".join(
                f"Test,Teacher,teacher{index}@moes.edu.mn,БАЗАН,Математик"
                for index in range(1, 31)
            )
        ).encode("utf-8")
        upload = UploadFile(filename="teachers.csv", file=BytesIO(content))

        with patch("services.teacher_import.create_teacher_account", side_effect=lambda teacher: {"email": teacher.email}):
            result = import_teacher_file(upload)

        self.assertEqual(len(result["created"]), 30)
        self.assertEqual(result["failed"], [])

    def test_import_passes_external_credentials_to_teacher_creation(self):
        content = (
            "first_name,last_name,email,unit,subject,password,esis_id,esis_pass,medle_id,medle_pass,moes_id,moes_pass\n"
            "Test,Teacher,teacher@moes.edu.mn,БАЗАН,Математик,portal-password,esis-user,esis-password,medle-user,medle-password,moes-user,moes-password\n"
        ).encode("utf-8")
        upload = UploadFile(filename="teachers.csv", file=BytesIO(content))

        with patch("services.teacher_import.create_teacher_account", return_value={"email": "teacher@moes.edu.mn"}) as create:
            result = import_teacher_file(upload)

        self.assertEqual(result["created"], [{"email": "teacher@moes.edu.mn"}])
        teacher = create.call_args.args[0]
        self.assertEqual(teacher.password, "portal-password")
        self.assertEqual(teacher.esis_id, "esis-user")
        self.assertEqual(teacher.esis_pass, "esis-password")
        self.assertEqual(teacher.medle_id, "medle-user")
        self.assertEqual(teacher.medle_pass, "medle-password")
        self.assertEqual(teacher.moes_id, "moes-user")
        self.assertEqual(teacher.moes_pass, "moes-password")

    def test_manager_import_rejects_rows_outside_assigned_unit(self):
        content = (
            "first_name,last_name,email,unit,subject\n"
            "Test,Teacher,teacher1@moes.edu.mn,БАЗАН,Математик\n"
            "Test,Teacher,teacher2@moes.edu.mn,НУЗАН,Математик\n"
        ).encode("utf-8")
        upload = UploadFile(filename="teachers.csv", file=BytesIO(content))
        manager = SimpleNamespace(app_metadata={"role": "manager", "manager_bands": ["primary"]})

        with patch("services.teacher_import.create_teacher_account", side_effect=lambda teacher: {"email": teacher.email}) as create:
            result = import_teacher_file(upload, manager=manager)

        self.assertEqual(result["created"], [{"email": "teacher1@moes.edu.mn"}])
        self.assertEqual(len(result["failed"]), 1)
        self.assertIn("Энэ нэгжийн багшид хандах эрхгүй", result["failed"][0]["detail"])
        create.assert_called_once()


if __name__ == "__main__":
    unittest.main()
