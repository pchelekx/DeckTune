import re
from pathlib import Path


def read(path):
    try:
        return Path(path).read_text().strip()
    except OSError:
        return ""


def model(name):
    name = name.lower()
    if "jupiter" in name:
        return "LCD"
    if "galileo" in name:
        return "OLED"
    return ""


def number(value):
    match = re.match(r"\d+(?:\.\d+)?", str(value).strip())
    return float(match[0]) if match else 0


def batteries():
    for bat in Path("/sys/class/power_supply").glob("BAT*"):
        if read(bat / "scope") != "Device" and read(bat / "present") != "0":
            yield bat


def duration(minutes):
    return f"{minutes // 60} ч {minutes % 60:02} мин" if minutes else ""


def download_release(tag, folder):
    import hashlib
    import json
    import os
    import ssl
    import tempfile
    from urllib.parse import urlsplit
    from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

    if not isinstance(tag, str) or not re.fullmatch(r"v[0-9]{1,7}(?:\.[0-9]{1,7}){2}(?:-beta(?:\.[0-9]{1,7})?)?", tag):
        raise ValueError("tag")

    class AssetRedirect(HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            url = urlsplit(newurl)
            if url.scheme != "https" or url.netloc != "release-assets.githubusercontent.com":
                raise ValueError("redirect")
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    context = ssl.create_default_context()
    try:
        import certifi
        context.load_verify_locations(certifi.where())
    except (ImportError, OSError):
        pass
    client = build_opener(AssetRedirect(), HTTPSHandler(context=context))

    def get(url, limit):
        request = Request(url, headers={"User-Agent": "DeckTune-Updater"})
        with client.open(request, timeout=12) as result:
            data = result.read(limit+1)
        if not data or len(data)>limit:
            raise ValueError("size")
        return data

    repo = "pchelekx/DeckTune"
    info = json.loads(get(f"https://api.github.com/repos/{repo}/releases/tags/{tag}", 512000))
    if info.get("draft") is not False or info.get("tag_name") != tag:
        raise ValueError("release")
    url = f"https://github.com/{repo}/releases/download/{tag}/DeckTune.zip"
    asset = next((a for a in info["assets"] if a.get("browser_download_url")==url
                  and a.get("state")=="uploaded" and a.get("name")=="DeckTune.zip"), None)
    if not asset or not 0 < asset["size"] <= 4000000:
        raise ValueError("asset")
    data = get(url, asset["size"])
    if (len(data)!=asset["size"] or not data.startswith(b"PK\x03\x04")
            or asset.get("digest")!="sha256:"+hashlib.sha256(data).hexdigest()):
        raise ValueError("digest")
    folder.mkdir(exist_ok=True)
    name = f"DeckTune-{tag}.zip"
    target = folder / name
    # Publish only a complete file. Never overwrite an existing download.
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as out:
        tmp = Path(out.name)
        try:
            out.write(data)
            out.close()
            try:
                os.link(tmp, target)
            except FileExistsError:
                if target.is_symlink() or not target.is_file() or target.stat().st_size!=len(data) or target.read_bytes()!=data:
                    raise
        finally:
            tmp.unlink(missing_ok=True)
    return name


class Plugin:
    async def download_update(self, tag):
        import asyncio
        import os
        from urllib.error import HTTPError, URLError
        home = Path(os.environ.get("DECKY_USER_HOME") or Path.home())
        try:
            name = await asyncio.wait_for(asyncio.to_thread(download_release, tag, home / "Downloads"), 35)
            return {"file": "Downloads/" + name}
        except HTTPError as e:
            return {"error": "HTTP " + str(e.code)}
        except (URLError, TimeoutError, asyncio.TimeoutError):
            return {"error": "network"}
        except FileExistsError:
            return {"error": "exists"}
        except OSError:
            return {"error": "Downloads"}
        except Exception:
            return {"error": "ZIP / SHA-256"}

    async def device(self):
        return model(" ".join(read("/sys/class/dmi/id/" + f) for f in ("board_name", "product_name")))

    async def battery_state(self):
        for bat in batteries():
            raw = read(bat / "capacity")
            if not raw.isdecimal() or not 0 <= int(raw) <= 100:
                continue
            percent = int(raw)
            wh = number(read(bat / "energy_now")) / 1e6
            if not wh:
                wh = number(read(bat / "energy_full")) * percent / 1e8
            return {"percent": percent, "wh": wh if 0 < wh <= 55 else None}
        return None

    async def sample(self):
        for bat in batteries():
            if read(bat / "status") != "Discharging":
                continue
            watts = number(read(bat / "power_now")) / 1e6
            if not watts:
                watts = number(read(bat / "current_now")) * number(read(bat / "voltage_now")) / 1e12
            energy = number(read(bat / "energy_full")) / 1e6
            if watts:
                return f"{watts:.1f} Вт" + (" · от 100% ≈ " + duration(round(60 * energy / watts)) if energy else "")
        return ""

    async def _main(self):
        pass

    async def _unload(self):
        pass
