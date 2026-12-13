import { fullBattery } from "./battery.ts";
import type { Report } from "./network";
const repo = "https://github.com/DeckSettings/game-reports-steamos/issues/";
export function reportForm(id: string, name: string, model: string) {
  const args = new URLSearchParams({
    template: "GAME-REPORT.yml",
    title: "Game report " + id,
    app_id: id,
    game_name: name.slice(0, 120),
    launcher: "Steam",
  });
  if (model === "OLED") args.set("device", "Valve Steam Deck OLED");
  return repo + "new?" + args.toString();
}
export function verified(body: string, id: string): Report[] {
  const data = JSON.parse(body);
  if (!Array.isArray(data?.items) || data.items.length > 50 || data.incomplete_results)
    throw Error("неполный ответ");
  const rows: Report[] = [];
  for (const item of data.items) {
    if (
      !item ||
      typeof item.body !== "string" ||
      item.body.length > 100000 ||
      item.state !== "open" ||
      !Number.isSafeInteger(item.number) ||
      item.repository_url !== "https://api.github.com/repos/DeckSettings/game-reports-steamos"
    )
      continue;
    const fields: Record<string, string> = Object.create(null);
    for (const part of String(item.body)
      .replace(/\r/g, "")
      .split(/^###\s+/m)) {
      const [key, ...lines] = part.split("\n");
      const v = lines.join("\n").trim().slice(0, 6000);
      if (v && v !== "_No response_") fields[key.trim()] = v.replace(/\*\*/g, "");
    }
    const device = fields.Device || "";
    if (fields["App ID"] !== id || !/^(Valve )?Steam Deck\b/i.test(device)) continue;
    const model = device.toUpperCase().match(/LCD|OLED/)?.[0] || "";
    const target = fields["Target Framerate"] || "";
    const tdp = fields["TDP Limit"] || "Не указано";
    rows.push({
      source: "Deck Verified Games",
      title: String(item.user?.login || "GitHub") + " · " + (fields.Summary || "#" + item.number),
      model,
      ...fullBattery(model, fields["Average Battery Power Draw"]),
      fps: parseFloat(target.replace(/[<>]/g, "")) || 0,
      fpsLabel: target,
      tdp: tdp.replace(/\s*w$/i, ""),
      url: repo + item.number,
      details: {
        Устройство: device,
        Цель: target,
        "Лимит FPS": fields["Disable Frame Limit"] === "On" ? "Выкл" : fields["Frame Limit"],
        "Средний расход, Вт": fields["Average Battery Power Draw"],
        "GPU, МГц": fields["Manual GPU Clock"],
        Разрешение: fields["Game Resolution"],
        Фильтр: fields["Scaling Filter"],
        Масштаб: fields["Scaling Mode"],
        Sharpness: fields["Sharpness"] ?? fields["FSR Sharpness"],
        VRR: fields["Enable VRR"],
        "Allow Tearing": fields["Allow Tearing"],
        "Half Rate Shading": fields["Half Rate Shading"],
        Система: fields["OS Version"],
        Совместимость: fields["Steam Play Compatibility Tool Used"],
        Версия: fields["Compatibility Tool Version"],
        Лаунчер: fields.Launcher,
        "Параметры запуска": fields["Custom Launch Options"],
        Экран: fields["Game Display Settings"],
        Графика: fields["Game Graphics Settings"],
        Заметки: fields["Additional Notes"],
        Обновлено: String(item.updated_at || "").slice(0, 10),
      },
    });
  }
  return rows;
}
