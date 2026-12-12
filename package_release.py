"""Build the installable ZIP from a tested Rollup build."""
import json
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

version = json.loads(Path("package.json").read_text(encoding="utf-8"))["version"]
tag = sys.argv[1]
channel = json.loads(Path("package.json").read_text(encoding="utf-8")).get("releaseChannel")
if tag != "v" + version + ("-" + channel if channel else ""):
    raise SystemExit("Tag does not match the installed update channel")
if not re.fullmatch(r"v" + re.escape(version) + r"(?:-[A-Za-z0-9][A-Za-z0-9.-]*)?", tag):
    raise SystemExit("Tag must match package.json version, optionally with a prerelease suffix")
files = ["main.py", "plugin.json", "package.json", "dist/index.js", "LICENSE", "THIRD_PARTY_NOTICES.txt"]
with ZipFile("DeckTune.zip", "w", ZIP_DEFLATED) as archive:
    archive.writestr("DeckTune/SOURCE.txt", f"https://github.com/pchelekx/DeckTune/tree/{tag}\n")
    for name in files:
        if not Path(name).stat().st_size:
            raise SystemExit(f"Empty file: {name}")
        archive.write(name, "DeckTune/" + name)
with ZipFile("DeckTune.zip") as archive:
    if archive.testzip() is not None:
        raise SystemExit("Invalid ZIP")
