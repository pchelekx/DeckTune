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


def duration(minutes):
    return f"{minutes // 60} ч {minutes % 60:02} мин" if minutes else ""


class Plugin:
    async def device(self):
        return model(" ".join(read("/sys/class/dmi/id/" + f) for f in ("board_name", "product_name")))

    async def sample(self):
        for bat in Path("/sys/class/power_supply").glob("BAT*"):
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
