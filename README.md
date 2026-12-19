<p align="center">
  <img src="assets/logo/DeckTune-256.png" width="104" height="104" alt="DeckTune">
</p>
<h1 align="center">DeckTune</h1>
<p align="center">Compare profiles for your current game, estimate remaining playtime and apply SteamOS settings directly from Decky.</p>
<p align="center"><strong>English</strong>　·　<a href="README.ru.md">Русский</a></p>
<!-- download:start -->
<p align="center">
  <a href="https://github.com/pchelekx/DeckTune/releases/download/v0.8.1/DeckTune.zip"><img src="https://img.shields.io/badge/Download_ZIP-v0.8.1-57BDF9?style=for-the-badge&amp;labelColor=101D2D" alt="Download ZIP · DeckTune v0.8.1"></a>
</p>
<!-- download:end -->

<p align="center"><a href="https://github.com/pchelekx/DeckTune/releases">All releases</a> · <a href="LICENSE">GPL-3.0-only</a> · <img src="https://img.shields.io/github/downloads/pchelekx/DeckTune/total?color=57BDF9&amp;labelColor=101D2D" alt="GitHub downloads"></p>

AI was used.

## Get started

1. Install [Decky Loader](https://decky.xyz/) and download **DeckTune.zip** using the button above to your Deck. Keep the ZIP intact.
2. In Gaming Mode, press **••• → Decky → ⚙**. Enable Decky’s developer mode.
3. Under **Developer**, select **Install Plugin from ZIP File** and choose the downloaded file.
4. Launch a Steam game, then open **••• → Decky → DeckTune**. Select **Find profiles**. Press **A** on a profile to see the full settings.

## Compare and apply settings

1. Open a report, select **Compare** and pick a second profile. **Differences only** hides matching values. A green plus marks higher average FPS, longer battery life or lower total power draw. The plus also marks lower TDP limits, higher resolutions, earlier dates, higher FPS limits and higher refresh rates.
2. Go back to the report, select **Apply** and choose the settings you want. Available controls come first. Unavailable settings appear below in grey with a reason.
3. Confirm your selection. DeckTune enables the SteamOS profile for the running game, checks its ID and shows the result for each setting.

Depending on the report and hardware, you can change FPS and TDP limits, GPU clock, refresh rate, scaling mode and filter, sharpness, VRR and tearing. On OLED, you can choose a 60 FPS cap for an uncapped LCD report. Adjust in-game graphics manually.

> Available settings depend on your Steam client version. Check the Performance menu after applying a profile and [report any discrepancies](https://github.com/pchelekx/DeckTune/issues).

## Choose a profile

The last applied report stays first and shows **Active** while the selected settings match the game's SteamOS profile. DeckTune checks them again when the game restarts without changing them. Other reports default to your model first. Use **Sort** to prioritize battery life, FPS, OLED or LCD. Orange labels identify OLED reports and blue labels identify LCD reports. If a source omits the model, DeckTune leaves it unspecified.

| Source | Reading the card |
| --- | --- |
| [ShareDeck](https://sharedeck.games/) | Average FPS when available, otherwise the frame limit. Battery life is estimated from power draw. |
| [SteamDeckHQ](https://steamdeckhq.com/) | Editorial presets with target FPS, graphics options and reported battery life when available. |
| [Deck Verified Games](https://deckverified.games/) | Community reports with target FPS ranges. DeckTune filters the first 50 open GitHub search results by Steam App ID and device. |

**How much playtime is left?** Cards and comparisons show a forecast next to the current charge. For example, 25 Wh remaining at 10 W total draw gives about 2 h 30 min. If power draw is missing, DeckTune scales a single full-charge estimate by your battery percentage when available. The TDP limit is excluded from this calculation.

## Favorites, presets and cache

- Select ☆ to bookmark a report. The favorites filter shows only bookmarked reports.
- Open **Recommendations** to choose a goal. Balanced requires both FPS and a battery estimate. Results favor your model when matching data is available.
- Select **Apply**, choose settings and select **+ My presets** to save an offline copy. You can undo the last change during the current game session.
- Automatic search reuses each source for up to six hours or 30 minutes for empty results. Manual refresh checks immediately. New reports are merged with saved entries, so reports removed by a site can remain visible.
- **Settings** is at the bottom of the main page. Clear the report cache there without losing favorites or presets.

## Settings

Under **⚙ Settings → Language**, select Match Steam or choose from 30 Steam interface locales plus Arabic with right-to-left layout. Unrecognized languages fall back to English. Community reports stay in their original language. Interface translations have been reviewed and tested programmatically. Native speaker feedback is welcome.

Settings also lets you change launch notifications and default sorting. Preferences are stored locally in Steam UI storage.

### Updates

Choose **Settings → Updates → Check for updates**. By default, DeckTune also checks for updates on game launch and caches the result for an hour. You can turn these alerts off separately. The GitHub request excludes the game ID. DeckTune checks for stable releases. Select **Download ZIP**. DeckTune verifies the SHA-256 digest and saves the archive in `~/Downloads`. Install it through **Developer → Install Plugin from ZIP File** in Decky.

### Network and privacy

Select **Find profiles** to search manually. In **Settings → Network**, optionally enable panel or launch searches, select individual sources and allow Jina fallback. Launch notifications require launch searches. Direct requests reveal your IP and App ID to the selected services. Relayed requests reveal them to Jina.

[Privacy](PRIVACY.md) · [Report a vulnerability](SECURITY.md)

If profiles are missing, check **Settings → Network** for the App ID and each source’s status. HTTP 403 means access was denied. For HTTP 429, wait before refreshing. Other sources can still return profiles. Non-Steam shortcuts are unsupported.

## Share your settings

Open **My report → Measure power draw** while unplugged. Take several readings during gameplay. Pick a destination and review the public report before submitting.

- **Report via GitHub** opens the Deck Verified Games form. Check the game, App ID and exact Deck model.
- **Report on ShareDeck** opens ShareDeck’s form. Sign in through Steam first. ShareDeck may require a public library and Steam ownership.

Both forms require direct access. Refresh DeckTune after the report is indexed.

## Development

Use Node.js 24, pnpm 11 and Python 3.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
python -m unittest
```

Run `node live.mjs` to test the online fallback. Package `main.py`, `plugin.json`, `package.json`, `dist/index.js`, `LICENSE` and `THIRD_PARTY_NOTICES.txt` under a single `DeckTune/` directory in the ZIP.

[Report a bug](https://github.com/pchelekx/DeckTune/issues/new) · Include the Steam App ID, Deck model, plugin version and network status.

## License

DeckTune code is licensed under the [GNU GPL version 3](LICENSE) (GPL-3.0-only). [Third-party components](THIRD_PARTY_NOTICES.txt) retain their respective licenses.
