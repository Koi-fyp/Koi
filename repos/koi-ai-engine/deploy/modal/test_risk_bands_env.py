"""Final batch 4.2: KOI_RISK_BANDS (crisis_app) — default keeps the current bands; a valid list replaces them; a bad
value fails at start-up. The Flow 4 modal, koi_policy and the chat handoff logic are not touched by this change."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import koi_crisis_core as core  # noqa: E402

HERE = os.path.dirname(__file__)


class RiskBandsEnv(unittest.TestCase):
    def test_default_is_current_bands(self):
        self.assertIsNone(core.parse_bands(None))
        self.assertIsNone(core.parse_bands(""))
        self.assertIsNone(core.parse_bands("   "))
        self.assertEqual(core.DEFAULT_BANDS, [0.40, 0.70, 0.90])          # unchanged constant

    def test_proposed_bands(self):
        b = core.parse_bands("0.50,0.90,0.97")
        self.assertEqual(b, [0.50, 0.90, 0.97])
        self.assertEqual(core.category(0.76, b, "HIGH"), "MODERATE")     # "I'm shy around new people" (measured)
        self.assertEqual(core.category(0.84, b, "HIGH"), "MODERATE")     # "I had a bad day"
        self.assertEqual(core.category(0.97, b, "HIGH"), "HIGH")
        self.assertEqual(core.category(0.99, b, "HIGH"), "HIGH")         # cap still HIGH, never CRITICAL

    def test_invalid_values_fail(self):
        for raw in ("0.9,0.5,0.97", "0.5,0.9", "0,0.5,0.9", "0.5,0.9,1.0", "a,b,c", "0.5,0.5,0.9"):
            with self.assertRaises(ValueError, msg=raw):
                core.parse_bands(raw)

    def test_crisis_app_wiring(self):
        src = open(os.path.join(HERE, "crisis_app.py"), encoding="utf-8").read()
        self.assertIn('"KOI_RISK_BANDS": os.environ.get("KOI_RISK_BANDS", "")', src)
        self.assertIn('env_bands = core.parse_bands(os.environ.get("KOI_RISK_BANDS"))', src)
        self.assertIn('"bands_source": self.bands_source', src)


if __name__ == "__main__":
    unittest.main()
