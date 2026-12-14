import unittest

from pydantic import ValidationError

from schemas.survey_records import SurveyQuestion


class SurveyQuestionImageTests(unittest.TestCase):
    def test_accepts_cloudinary_question_image(self):
        question = SurveyQuestion(
            text="Асуулт",
            type="short_text",
            image_url="https://res.cloudinary.com/school/image/upload/question.jpg",
        )

        self.assertEqual(question.model_dump()["image_url"], "https://res.cloudinary.com/school/image/upload/question.jpg")

    def test_rejects_non_cloudinary_question_image(self):
        with self.assertRaises(ValidationError):
            SurveyQuestion(text="Асуулт", type="short_text", image_url="https://example.com/question.jpg")


if __name__ == "__main__":
    unittest.main()
