import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException

from schemas.teacher_records import AnnouncementCreate, SurveyCreate, SurveyQuestion
from services.school_announcements import _can_view_announcement, create_announcement, list_announcements
from services.school_survey_listing import list_surveys
from services.school_survey_mutations import create_survey


class SchoolContentScopeTests(unittest.TestCase):
    def setUp(self):
        self.manager = SimpleNamespace(
            id="manager-1",
            email="manager@moes.edu.mn",
            app_metadata={"role": "manager", "manager_bands": ["middle"], "manager_unit": "БУЗАН"},
            user_metadata={"unit": ""},
        )

    def test_manager_can_view_public_participation_and_only_scoped_announcements(self):
        self.assertTrue(_can_view_announcement(
            {"kind": "Мэдээлэл", "info_type": "Оролцоо", "target_units": ["НУЗАН"]},
            "teacher-1",
            self.manager,
        ))
        self.assertTrue(_can_view_announcement(
            {"kind": "Зар", "target_units": ["БУЗАН"]},
            "teacher-1",
            self.manager,
        ))
        self.assertTrue(_can_view_announcement(
            {"kind": "Зар", "target_units": []},
            "teacher-1",
            self.manager,
        ))
        self.assertFalse(_can_view_announcement(
            {"kind": "Зар", "target_units": ["НУЗАН"]},
            "teacher-1",
            self.manager,
        ))

    def test_manager_can_only_publish_announcements_to_assigned_unit(self):
        announcement = AnnouncementCreate(
            title="Зар",
            body="Мэдэгдэл",
            target_units=["НУЗАН"],
            kind="Зар",
        )
        with self.assertRaises(HTTPException) as raised:
            create_announcement(self.manager, announcement)
        self.assertEqual(raised.exception.status_code, 403)

    def test_manager_survey_listing_and_results_are_scoped_to_assigned_unit(self):
        surveys = [
            {"id": "global", "target_units": []},
            {"id": "buzan", "target_units": ["БУЗАН"]},
            {"id": "nuzan", "target_units": ["НУЗАН"]},
        ]
        responses = [
            {"teacher_id": "teacher-buzan", "respondent_name": "БУЗАН багш", "payload": {"survey_id": "global", "question_index": 0, "option": "Тийм"}},
            {"teacher_id": "teacher-nuzan", "respondent_name": "НУЗАН багш", "payload": {"survey_id": "global", "question_index": 0, "option": "Үгүй"}},
        ]
        with (
            patch("services.school_survey_listing.list_school_surveys", return_value=[{"payload": item} for item in surveys]),
            patch("services.school_survey_listing.list_survey_responses", return_value=responses) as load_responses,
            patch("services.school_survey_listing.list_teacher_profiles", return_value=[
                {"user_id": "teacher-buzan", "role": "teacher", "unit": "БУЗАН"},
                {"user_id": "teacher-nuzan", "role": "teacher", "unit": "НУЗАН"},
            ]),
        ):
            result = list_surveys(self.manager)

        self.assertEqual({item["id"] for item in result}, {"global", "buzan"})
        global_survey = next(item for item in result if item["id"] == "global")
        self.assertEqual(global_survey["response_ids"], ["teacher-buzan"])
        self.assertEqual(global_survey["respondent_names"], ["БУЗАН багш"])
        self.assertTrue(global_survey["can_view_results"])
        load_responses.assert_called_once_with(survey_ids={"global", "buzan"})

    def test_announcement_list_skips_activity_scan_for_advertisements(self):
        with (
            patch("services.school_announcements.list_school_announcements", return_value=[]),
            patch("services.school_announcements.list_portal_records") as list_activities,
        ):
            self.assertEqual(list_announcements(self.manager, kind="Зар"), [])

        list_activities.assert_not_called()

    def test_manager_cannot_create_survey_outside_assigned_unit(self):
        survey = SurveyCreate(
            title="Судалгаа",
            questions=[SurveyQuestion(text="Асуулт", type="short_text")],
            target_units=["НУЗАН"],
            starts_at="2026-12-07T00:00:00+00:00",
            ends_at="2026-12-08T00:00:00+00:00",
        )
        with self.assertRaises(HTTPException) as raised:
            create_survey(self.manager, survey)
        self.assertEqual(raised.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
