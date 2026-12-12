import unittest
from unittest.mock import patch
import main


class Tests(unittest.TestCase):
    def test_device(self):
        self.assertEqual([main.model(v) for v in ("Galileo", "Jupiter", "Other")], ["OLED", "LCD", ""])


