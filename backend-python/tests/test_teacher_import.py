import unittest
from io import BytesIO
from unittest.mock import patch

from fastapi import UploadFile

from services.teacher_import import import_teacher_file


class TeacherImportTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
