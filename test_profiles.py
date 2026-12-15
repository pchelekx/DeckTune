import unittest
from unittest.mock import patch
import main


class Tests(unittest.TestCase):
    def test_device(self):
        self.assertEqual([main.model(v) for v in ("Galileo", "Jupiter", "Other")], ["OLED", "LCD", ""])

    def test_battery_state(self):
        import asyncio
        from pathlib import Path
        values = {"capacity": "50", "energy_now": "23800000", "energy_full": "49000000"}
        with patch.object(Path, "glob", return_value=[Path("BAT1")]), patch("main.read", side_effect=lambda path: values.get(path.name, "")):
            def read_battery():
                return asyncio.run(main.Plugin().battery_state())
            self.assertEqual(read_battery(), {"percent": 50, "wh": 23.8})
            del values["energy_now"]
            self.assertEqual(read_battery()["wh"], 24.5)
            values["capacity"] = "101"
            self.assertIsNone(read_battery())

    def test_draw(self):
        import asyncio
        from pathlib import Path
        values = {"status":"Discharging","power_now":"12500000","energy_full":"50000000"}
        with patch("main.batteries",return_value=[Path("BAT1")]), patch("main.read",side_effect=lambda path:values.get(path.name,"")):
            plugin=main.Plugin()
            self.assertIn("12.5",asyncio.run(plugin.sample()))
            values.update(power_now="0",current_now="1000000",voltage_now="9800000")
            self.assertIn("9.8",asyncio.run(plugin.sample()))
            values.update(status="Charging")
            self.assertEqual(asyncio.run(plugin.sample()),"")
