<p align="center">
  <img src="assets/logo/DeckTune-256.png" width="104" height="104" alt="DeckTune">
</p>
<h1 align="center">DeckTune</h1>
<p align="center">Compare profiles for your current game, estimate remaining playtime and apply SteamOS settings directly from Decky.</p>
<p align="center"><strong>English</strong>　·　<a href="README.ru.md">Русский</a></p>
<!-- download:start -->
<p align="center">
  <a href="https://github.com/pchelekx/DeckTune/releases/download/v0.9.0/DeckTune.zip"><img src="https://img.shields.io/badge/Download_ZIP-v0.9.0-57BDF9?style=for-the-badge&amp;labelColor=101D2D" alt="Download ZIP · DeckTune v0.9.0"></a>
</p>
<!-- download:end -->

<p align="center"><a href="https://github.com/pchelekx/DeckTune/releases">All releases</a> · <a href="LICENSE">GPL-3.0-only</a> · <img src="https://img.shields.io/github/downloads/pchelekx/DeckTune/total?color=57BDF9&amp;labelColor=101D2D" alt="GitHub downloads"></p>

[Install](#install) · [Choose a profile](#choose-a-profile) · [Compare](#compare) · [Apply](#apply) · [Settings](#settings) · [Updates](#updates) · [Help](#help)

## Install

1. Install [Decky Loader](https://decky.xyz/) and download **DeckTune.zip** using the button above to your Deck. Keep the ZIP intact.
2. In Gaming Mode, press **••• → Decky → ⚙**. Enable Decky’s developer mode.
3. Under **Developer**, select **Install Plugin from ZIP File** and choose the downloaded file.

### First launch

Start a game from your Steam library and open **••• → Decky → DeckTune**. Check the game title and Deck model. Search is manual by default. Select **Find profiles**.

| Classic | Cozy |
| :---: | :---: |
| <img src="assets/classic-top-en.png" width="300" alt="DeckTune main menu · Classic"> | <img src="assets/cozy-top-en.png" width="300" alt="DeckTune main menu · Cozy"> |

## Choose a profile

Each card shows the Deck model, FPS, TDP limit and estimated battery life when available. Press **A** to open the full report.

| Classic | Cozy |
| :---: | :---: |
| <img src="assets/classic-en.png" width="300" alt="DeckTune · Classic"> | <img src="assets/cozy-en.png" width="300" alt="DeckTune · Cozy"> |

- **Sort** puts your model first by default. You can prioritize battery life, FPS, OLED (orange) or LCD (blue).
- **Recommendations** considers your model and goal. Balanced requires both FPS and a battery estimate.
- **Favorites** helps you find reports again. Select ☆ on a report, then use the favorites filter.

### Where the numbers come from

| Source | Reading the card |
| --- | --- |
| [ShareDeck](https://sharedeck.games/) | Average FPS when available, otherwise the frame limit. Battery life is estimated from power draw. |
| [SteamDeckHQ](https://steamdeckhq.com/) | Editorial presets with target FPS, graphics options and reported battery life when available. |
| [Deck Verified Games](https://deckverified.games/) | Community reports with target FPS ranges. DeckTune filters the first 50 open GitHub search results by Steam App ID and device. |

### Remaining playtime

DeckTune divides the energy left in your battery by the **total device power draw** in the report. For example, 25 Wh at 10 W gives about 2 h 30 min. The TDP limit plays no part in this calculation.

If SteamOS only reports a percentage, DeckTune uses your model’s nominal battery capacity. If power draw is missing, DeckTune scales the reported full-charge runtime by your current battery percentage. This fallback requires a single duration and skips ranges.

## Compare

Open a report, select **Compare** and pick a second profile. The first is **A** and the second is **B**. Turn on **Differences only** to hide matching values.

| Classic | Cozy |
| :---: | :---: |
| <img src="assets/compare-classic-en.png" width="300" alt="Classic theme showing two Dead Cells profiles"> | <img src="assets/compare-cozy-en.png" width="300" alt="Two OLED profiles for Dead Cells in Cozy"> |

### Read the results

A green **+** marks higher average FPS, longer battery life or lower total power draw. A red **−** marks the opposite value.

| Classic | Cozy |
| :---: | :---: |
| <img src="assets/compare-values-classic-en.png" width="300" alt="Classic comparison of FPS, battery life and power draw"> | <img src="assets/compare-values-en.png" width="300" alt="Average FPS, battery life, remaining playtime and power draw"> |

For other fields, the plus marks a lower TDP limit, higher resolution, earlier date, higher FPS cap or higher refresh rate. Weigh these against your goal. For instance, a higher FPS cap alone does not guarantee smoother gameplay.

## Apply

1. Open a report and select **Apply**. Available controls come first. Unavailable settings appear below in grey with an explanation.
2. Turn on only the settings you want. The example below selects just the 5 W TDP limit.
3. Confirm your selection. DeckTune enables the SteamOS profile for the running game, checks its ID and shows the result for each setting.

| Classic | Cozy |
| :---: | :---: |
| <img src="assets/apply-classic-en.png" width="300" alt="Classic theme with only the 5 W TDP limit selected"> | <img src="assets/apply-cozy-en.png" width="300" alt="Cozy theme with only the 5 W TDP limit selected"> |

Depending on the report, hardware and Steam client version, you can change FPS and TDP limits, GPU clock, refresh rate, scaling mode and filter, sharpness, VRR and tearing. On OLED, you can choose a 60 FPS cap for an uncapped LCD report. Adjust in-game graphics manually.

- **Active** means the selected settings match the game’s SteamOS profile. That report stays at the top. When you restart the game, DeckTune checks the settings without reapplying them.
- **Undo changes** restores the previous values during the current game session only.
- **+ My presets** saves your selection for offline use. Choose the settings on the Apply screen before saving.

## Settings

Open **Settings** at the bottom of the main screen to change default sorting and notifications. Preferences stay on the device.

### Appearance and language

Open **Settings → Appearance → Interface style** to switch between **Classic** (default) and **Cozy**. Cozy uses the bundled Tiny5 pixel font and a segmented battery gauge. Pick one of five accent colors and toggle the Steam Deck illustration in the live preview. The choices stay on this device.

<p align="center"><img src="assets/settings-cozy-en.png" width="300" alt="Cozy settings with the Mint accent, Steam Deck illustration and live preview"></p>

Under **Appearance → Language**, keep **Match Steam** or choose from 30 Steam interface languages plus Arabic. Unrecognized languages fall back to English. Community reports stay in their original language.

### Search and privacy

Under **Report search**, enable automatic searches when you open the panel or launch a game. Profile notifications at launch require launch searches.

Choose sites under **Sources**. Direct requests share your IP address and the game’s App ID with those sites. If you enable the optional Jina fallback under **Privacy**, Jina also receives these details on relayed requests.

[Privacy](PRIVACY.md) · [Report a vulnerability](SECURITY.md)

### Cache and offline use

You can open cached reports offline. Automatic searches reuse results from each source for up to six hours or 30 minutes for empty results. Select **Refresh** to check immediately.

New reports merge with saved entries, so reports removed by a site can remain visible. Clearing the cache in Settings preserves favorites and presets.

## Updates

1. Open **Settings → Updates → Check for updates**.
2. Select **Download ZIP**. DeckTune verifies the SHA-256 digest and saves the archive in `~/Downloads`.
3. In Decky, select **Developer → Install Plugin from ZIP File** and choose the downloaded archive.

By default, DeckTune checks GitHub for stable releases on game launch without sending the App ID. Results are cached for an hour. You can disable update notifications separately.

## Share your settings

Open **My report → Measure power draw** while unplugged. Take several readings during gameplay. Pick a destination and review the public report before submitting.

- **Report via GitHub** opens the Deck Verified Games form. Check the game, App ID and exact Deck model.
- **Report on ShareDeck** opens ShareDeck’s form. Sign in through Steam first. ShareDeck may require a public library and Steam ownership.

Both forms require direct access. Refresh DeckTune after the report is indexed.

## Help

| Problem | What to check |
| --- | --- |
| No profiles | Open **Settings → Privacy** and check the App ID and source status. Non-Steam shortcuts are unsupported. |
| HTTP 403 or 429 | 403 means access was denied. For 429, wait before refreshing. Other sources may still return profiles. |
| Settings did not change | Check each result and verify the values in the SteamOS Performance menu for the current game. |

[Report a bug](https://github.com/pchelekx/DeckTune/issues/new) · Include the Steam App ID, Deck model, plugin version and network status.

## Build and test

Use Node.js 24, pnpm 11 and Python 3.

```sh
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit
pnpm build
pnpm test
python -m unittest
python package_release.py v0.9.0
```

The script creates `DeckTune.zip` in the project root. The tag must match the version in `package.json` prefixed with `v`. Run `node live.mjs` to test the online fallback.

## License

DeckTune code is licensed under the [GNU GPL version 3](LICENSE) (GPL-3.0-only). [Third-party components](THIRD_PARTY_NOTICES.txt) retain their respective licenses.

AI was used.
