<p align="center">
  <img src="assets/logo/DeckTune-256.png" width="104" height="104" alt="DeckTune">
</p>
<h1 align="center">DeckTune</h1>
<p align="center">Compare FPS, battery life and TDP limits for the game running on your Steam Deck.</p>
<p align="center"><strong>English</strong>　·　<a href="README.ru.md">Русский</a></p>
<p align="center">
  <a href="https://github.com/pchelekx/DeckTune/releases/download/v0.5.1-beta.3/DeckTune.zip"><img src="https://img.shields.io/badge/Download_ZIP-v0.5.1_beta.3-57BDF9?style=for-the-badge&amp;labelColor=101D2D" alt="Download DeckTune 0.5.1 beta.3 ZIP"></a>
</p>

<p align="center"><a href="https://github.com/pchelekx/DeckTune/releases">All releases</a> · <a href="LICENSE">GPL-3.0-only</a> · <img src="https://img.shields.io/github/downloads/pchelekx/DeckTune/total?color=57BDF9&amp;labelColor=101D2D" alt="GitHub downloads"></p>

AI was used.

## Get started

1. Install [Decky Loader](https://decky.xyz/) and download [DeckTune 0.5.1-beta.3](https://github.com/pchelekx/DeckTune/releases/download/v0.5.1-beta.3/DeckTune.zip) to your Deck. Keep the ZIP intact.
2. In Gaming Mode, press **••• → Decky → ⚙**. Enable Decky’s developer mode.
3. Under **Developer**, select **Install Plugin from ZIP File** and choose the downloaded file.
4. Launch a Steam game, then open **••• → Decky → DeckTune**. Select **Find profiles**. Press **A** on a profile to see the full settings.

> **Beta** · Automated tests pass. Testing on physical Steam Deck hardware is still pending. Apply settings manually in SteamOS and the game’s graphics menu.

## Choose a profile

DeckTune shows your model first. Use **Sort** to prioritize battery life, FPS, OLED or LCD. Orange labels identify OLED reports and blue labels identify LCD reports. If a source omits the model, DeckTune leaves it unspecified.

| Source | Reading the card |
| --- | --- |
| [ShareDeck](https://sharedeck.games/) | Average FPS when available, otherwise the frame limit. Battery life is estimated from power draw. |
| [SteamDeckHQ](https://steamdeckhq.com/) | Editorial presets with target FPS, graphics options and reported battery life when available. |
| [Deck Verified Games](https://deckverified.games/) | Community reports with target FPS ranges. DeckTune filters the first 50 open GitHub search results by Steam App ID and device. |

**TDP and battery life** · A player might set a 10 W TDP limit while the whole Deck draws 15 W. At that draw, a 50 Wh OLED battery would last about 3 h 20 min. Estimates marked **≈** use 50 Wh for OLED and 40 Wh for LCD. Battery health, brightness and the scene can change the result.

## Settings

Under **⚙ Settings → Language**, select Match Steam or choose from 30 Steam interface locales plus Arabic with right-to-left layout. Unrecognized languages fall back to English. Community reports stay in their original language. Interface translations have been reviewed and tested programmatically. Native speaker feedback is welcome.

Settings also lets you change launch notifications and default sorting. Preferences are stored locally in Steam UI storage.

### Updates

Choose **Settings → Updates → Check for updates**. This manual check requests public releases directly from GitHub without the game ID. Beta builds check both beta and stable releases. Stable builds check stable releases only. From 0.5.1, the download button saves a verified ZIP to ~/Downloads without the Steam browser. For older versions, use a browser in Desktop Mode. For a first install, download **DeckTune.zip** and install it through **Developer → Install Plugin from ZIP File**.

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
node test_ui.mjs
node test_settings.mjs
node test_locales.mjs
node test_privacy.mjs
node test_updates.mjs
python -m unittest
```

Run `node live.mjs` to test the online fallback. Package `main.py`, `plugin.json`, `package.json`, `dist/index.js`, `LICENSE` and `THIRD_PARTY_NOTICES.txt` under a single `DeckTune/` directory in the ZIP.

[Report a bug](https://github.com/pchelekx/DeckTune/issues/new) · Include the Steam App ID, Deck model, plugin version and network status.

## License

DeckTune code is licensed under the [GNU GPL version 3](LICENSE) (GPL-3.0-only). [Third-party components](THIRD_PARTY_NOTICES.txt) retain their respective licenses.
