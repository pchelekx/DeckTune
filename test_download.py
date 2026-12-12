import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import main


class Downloads(unittest.TestCase):
    def test_bad_tag(self):
        with self.assertRaises(ValueError):
            main.download_release("invalid", Path("."))

    @patch("urllib.request.build_opener")
    def test_verified_only(self, build):
        tag = "v0.5.0-beta"
        data = b"PK\x03\x04test"
        url = f"https://github.com/pchelekx/DeckTune/releases/download/{tag}/DeckTune.zip"
        meta = json.dumps(dict(tag_name=tag, draft=False, assets=[
            dict(name="DeckTune.zip", state="uploaded", size=len(data),
                 browser_download_url=url, digest="sha256:"+hashlib.sha256(data).hexdigest())
        ])).encode()
        def responses(body):
            build.return_value.open.side_effect = [io.BytesIO(meta), io.BytesIO(body)]
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            responses(data[:-1]+b"x")
            with self.assertRaises(ValueError):
                main.download_release(tag, folder)
            self.assertEqual(list(folder.iterdir()), [])
            responses(data)
            file = folder / main.download_release(tag, folder)
            self.assertEqual(file.read_bytes(), data)
            responses(data)
            self.assertEqual(main.download_release(tag, folder), file.name)
            file.write_bytes(b"other")
            responses(data)
            with self.assertRaises(FileExistsError):
                main.download_release(tag, folder)
            self.assertEqual(file.read_bytes(), b"other")
            self.assertEqual(list(folder.iterdir()), [file])
