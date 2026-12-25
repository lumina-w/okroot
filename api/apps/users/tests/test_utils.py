from django.test import TestCase

from apps.users.utils import (
    calculate_calorie_target,
    calculate_macro_targets,
    calculate_tdee,
)


class TDEECalculationTest(TestCase):
    def test_tdee_sedentary_female(self):
        # BMR = (10*60) + (6.25*165) - (5*30) - 161 = 1320.25
        # TDEE = 1320.25 * 1.2 = 1584.3 → 1584
        result = calculate_tdee(60, 165, 30, "sedentary", "female")
        self.assertEqual(result, 1584)

    def test_tdee_moderate_female(self):
        # BMR = 1320.25, TDEE = 1320.25 * 1.55 = 2046.39 → 2046
        result = calculate_tdee(60, 165, 30, "moderate", "female")
        self.assertEqual(result, 2046)

    def test_tdee_male(self):
        # BMR male = (10*80) + (6.25*180) - (5*25) + 5 = 800 + 1125 - 125 + 5 = 1805
        # TDEE sedentary = 1805 * 1.2 = 2166
        result = calculate_tdee(80, 180, 25, "sedentary", "male")
        self.assertEqual(result, 2166)

    def test_unknown_activity_falls_back_to_sedentary(self):
        result_unknown = calculate_tdee(60, 165, 30, "unknown_level", "female")
        result_sedentary = calculate_tdee(60, 165, 30, "sedentary", "female")
        self.assertEqual(result_unknown, result_sedentary)


class CalorieTargetTest(TestCase):
    def test_reduce_fat_normal(self):
        self.assertEqual(calculate_calorie_target(2000, "reduce_fat"), 1700)

    def test_reduce_fat_never_below_1200(self):
        self.assertEqual(calculate_calorie_target(1400, "reduce_fat"), 1200)
        self.assertEqual(calculate_calorie_target(1000, "reduce_fat"), 1200)

    def test_build_muscle(self):
        self.assertEqual(calculate_calorie_target(2000, "build_muscle"), 2250)

    def test_maintain(self):
        self.assertEqual(calculate_calorie_target(2000, "maintain"), 2000)

    def test_none_goal(self):
        self.assertEqual(calculate_calorie_target(2000, "none"), 2000)


class MacroTargetsTest(TestCase):
    def test_default_goal(self):
        self.assertEqual(
            calculate_macro_targets(60, 1800, "maintain"),
            {"protein_g": 72, "carbs_g": 225, "fat_g": 68},
        )

    def test_protein_depends_on_the_goal(self):
        for goal, protein in (
            ("build_muscle", 108),
            ("reduce_fat", 96),
            ("maintain", 72),
            ("none", 72),
        ):
            with self.subTest(goal=goal):
                targets = calculate_macro_targets(60, 1800, goal)
                self.assertEqual(targets["protein_g"], protein)

    def test_protein_is_clamped_to_its_share_of_the_calories(self):
        light = calculate_macro_targets(40, 2000, "maintain")
        heavy = calculate_macro_targets(150, 2000, "build_muscle")
        self.assertEqual(light["protein_g"], 75)  # 15%
        self.assertEqual(heavy["protein_g"], 150)  # 30%

    def test_diabetes_lowers_carbs_and_raises_fat(self):
        self.assertEqual(
            calculate_macro_targets(60, 1800, "maintain", is_diabetica=True),
            {"protein_g": 72, "carbs_g": 180, "fat_g": 88},
        )

    def test_none_without_weight_or_calorie_target(self):
        self.assertIsNone(calculate_macro_targets(None, 1800, "maintain"))
        self.assertIsNone(calculate_macro_targets(60, None, "maintain"))
        self.assertIsNone(calculate_macro_targets(60, -10, "maintain"))
