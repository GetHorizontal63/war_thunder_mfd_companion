<p align="center">
  <img src="docs/img/wt-logo.png" width="220" alt="War Thunder logo">
</p>

<h1 align="center">WT MFD</h1>

<p align="center"><b>Turn a second monitor, tablet or spare PC into a multi-function display for War Thunder.</b></p>

<p align="center"><img src="docs/img/hero.png" alt="Two MFD screens side by side: the game map on the left and flight instruments on the right"></p>

<p align="center"><i>The map screenshots in this guide come from a real air battle. The flight, engine and log pages use the app's demo data, so you can follow along without a match.</i></p>

Live map with range rings, flight instruments, engine data and the battle log, on real-looking MFDs with working push-buttons. It's one file with nothing to install, and any screen with a web browser can show it.

> [!NOTE]
> This is an unofficial fan project, not made or endorsed by Gaijin. It reads the local web API War Thunder publishes. It never touches game memory and never sends input to the game. See [Fair play](#fair-play).

---

## Contents

| | |
|---|---|
| [Quick start](#quick-start) | Get it running in a minute |
| [What you need](#what-you-need) | Requirements and what to expect |
| [The screen at a glance](#screen) | What every button does |
| [Set up your displays](#displays) | Second monitor, another PC, tablet, [multiple screens](#multiple-screens), layouts |
| [The pages](#pages) | MAP, FLT, ENG, LOG and RAW, with pictures |
| [Display settings](#settings) | Colour, units, brightness, text size |
| [Troubleshooting](#troubleshooting) | Fixes for common problems, step by step |
| [Reference](#reference) | Options, limits, fair play, how it works |

---

<a id="quick-start"></a>

## Quick start

| 1. Start the app | 2. See the MFD | 3. Fly |
|---|---|---|
| Double-click **`WtMfd.exe`** in the `publish` folder.<br>A console window opens. **Leave it open.** | Your browser opens by itself at:<br>**http://localhost:8112** | Start War Thunder and spawn. The status at the top left turns to **LINKED**. |

To look around without the game, open a terminal in the `publish` folder and run the demo:

```
.\WtMfd.exe --demo
```

> [!IMPORTANT]
> The app only answers on the PC it's running on until you start it with `--lan`. To open it from another PC or a tablet, see [Another PC or a tablet](#lan).

---

<a id="what-you-need"></a>

## What you need

- **Windows PC** running War Thunder. `WtMfd.exe` runs on that PC.
- **Any up-to-date browser** on the screen you want to use: the same PC, another PC, a tablet or a phone.
- **Nothing else.** No game mods, accounts or API keys.

**What you'll see, and when:**

| Status (top left) | Lamps on the MFD | Meaning |
|---|---|---|
| **NO GAME** | Off | The app is running but War Thunder isn't answering |
| **IN GAME** | Amber | War Thunder is running, but you haven't spawned |
| **LINKED** | Green | You're flying and live data is flowing |

---

<a id="screen"></a>

## The screen at a glance

<img src="docs/img/tour.png" alt="An MFD showing the map, with numbered callouts on every control">

| # | What it is | What it does |
|:-:|---|---|
| 1 | **Status** | NO GAME, IN GAME or LINKED, with your aircraft's name beside it. |
| 2 | **Layout** | Shows **1**, **2**, **3H** (three side by side), **3V** (three stacked) or **4** MFDs. |
| 3 | **Lamps** | Green when live, amber while waiting for you to spawn. |
| 4 | **Top row** | Page select: **AUTO**, **MAP**, **FLT**, **ENG**. |
| 5 | **LOG** | The battle log page. |
| 6 | **RAW** | Every field the game is sending. |
| 7 | **Colour** | Shows the display colour. Press to step through white, green and blue. |
| 8 | **Units** | Shows **IMP** or **MET**. Press to switch. |
| 9 | **FULL** | Puts the browser into full screen. Press again to leave. |
| 10 | **Side buttons** | Belong to the page on screen, so they change with it. A lit legend means that option is on. |
| 11 | **GAIN** rocker | Text size. |
| 12 | **BRT** rocker | Brightness. |
| 13 | **SYM** rocker | Display colour, in either direction. |
| 14 | **CON** rocker | Contrast. |

Each legend sits next to the physical button it belongs to, so press the button beside the word. On a touchscreen, tap it.

> [!TIP]
> **AUTO** picks the right page for you: **FLT** once you're flying, **MAP** until then.

---

<a id="displays"></a>

## Set up your displays

### Second monitor

1. Start `WtMfd.exe`. The MFD opens in your browser.
2. Drag the browser window onto your second monitor.
3. Press **FULL** (9) on the MFD.
4. Start the game on your main monitor.

If the MFD stops updating while the game is in front, run War Thunder in **borderless** mode.

<a id="lan"></a>

### Another PC or a tablet

1. Close the app if it's running.
2. Open a terminal in the `publish` folder on the **gaming PC** and run:
   ```
   .\WtMfd.exe --lan
   ```
3. The console prints an address such as `http://192.168.1.20:8112`.
4. Open that address on the other device, including the `:8112`.
5. If Windows Firewall asks, press **Allow**.

Both devices must be on the same network. To skip typing it, make a shortcut to `WtMfd.exe` and add ` --lan` to the end of its **Target** box.

<a id="android"></a>

### Android app

The Android app shows the MFD full screen, keeps the screen on and remembers your PC, so you only set it up once. It needs Android 8 or newer. There's no ready-made download yet, so build `WtMfd.apk` first: see [Build the Android app](#build-android).

1. Copy `WtMfd.apk` to the phone and open it. Android asks you to allow installs from that source the first time.
2. Start the app on the gaming PC with `.\WtMfd.exe --lan`.
3. Connect the phone to the same network, open **WT MFD** and tap **FIND MY PC**. If it isn't found, type the address the console prints.

After that, opening the app goes straight to your MFD with the layout you last used. Press **Back** to reload, change PC or close the app.

<a id="multiple-screens"></a>

### Multiple MFD screens

Just open the same address on each screen. Every screen gets the same live data, and each one has its own pages and layout. You only ever run one copy of `WtMfd.exe`.

**On monitors connected to the gaming PC:**

1. Start `WtMfd.exe`. The first MFD opens in your browser.
2. Press **Ctrl + N** for a new browser window, and go to **http://localhost:8112**.
3. Drag each window to its own monitor.
4. Choose the pages you want on each one, then press **FULL** on each.

**On other PCs or tablets:**

1. Start the app with `.\WtMfd.exe --lan` (see [Another PC or a tablet](#lan)).
2. Open the printed address, such as `http://192.168.1.20:8112`, on every device.

| Screen | Example address |
|---|---|
| Left monitor | `http://localhost:8112/?panes=map` |
| Right monitor | `http://localhost:8112/?panes=flt` |
| Tablet | `http://192.168.1.20:8112/?panes=eng,log` |

> [!TIP]
> Bookmark each screen's address so it comes back the same way every time. Use a new **window** for each screen, not a tab: a browser pauses tabs that aren't on show.

Windows in the same browser share colour, units, brightness, contrast, text size and the FLT view, and pick up a change when reloaded. Each separate device keeps its own. A browser allows about six live connections to one address, so stay within six MFD windows per browser. Use **1**, **2**, **3H**, **3V** or **4** to put several MFDs in one window instead.

### Layouts

| 3H: three side by side | 3V: three stacked |
|---|---|
| <img src="docs/img/layout-3h.png" alt="Three MFDs side by side showing map, flight and engine pages"> | <img src="docs/img/layout-3v.png" width="260" alt="Three MFDs stacked vertically"> |

<img src="docs/img/layout-four.png" width="620" alt="Four MFDs in a grid, in blue with metric units">

Press a **Layout** button (2), then choose a page on each MFD. Going to fewer MFDs keeps the ones nearest the top left, and they carry on exactly as they were. The map also remembers its view, range ring, zoom, mark and NE MAP setting when you switch pages, change layout or reload. The layout is saved in the address bar, so you can bookmark one for each screen:

| Address ending | Shows |
|---|---|
| `?panes=auto` | One MFD that follows what you're doing |
| `?panes=map,auto` | Map beside the flight instruments |
| `?panes=map,flt,eng&layout=h` | Three side by side |
| `?panes=map,flt,eng&layout=v` | Three stacked |
| `?panes=map,flt,eng,log` | Four in a grid |
| `?full=flt&shape=circle` | The round instrument alone, for a dedicated display |

---

<a id="pages"></a>

## The pages

### MAP: combat view

<img src="docs/img/map-combat.png" alt="The combat map with numbered callouts on its controls and markers">

| # | What it is | What it does |
|:-:|---|---|
| 1 | **CBT** | Combat view, shown here. |
| 2 | **RNG** | Distance view, with range rings. |
| 3 | **FOLLOW** | Keeps you centred as you move. |
| 4 | **FIXED** | Holds the map still. |
| 5 | **ZOOM+** | Zooms in. |
| 6 | **ZOOM−** | Zooms out. |
| 7 | **FIT** | Frames the battle area and goes back to FIXED. |
| 8 | **You** | The white arrow, with a line showing your recent track. |
| 9 | **Objectives** | Diamonds mark bombing and defend points in an air battle. In a ground battle, capture zones show as rings with their letters. Everything uses the colours the game sends and flashes the way the game's own map does. |
| 10 | **Mark** | Tap anywhere to drop a mark. Tap again to clear it. |
| 11 | **Readout** | Your grid square, the mark's square, and the distance and bearing to it. |
| 12 | **Scale bar** | In your chosen units. |
| 13 | **Grid** | Letters and numbers for the battle area. Everything outside it is shaded. |

You can also scroll to zoom, drag to pan and pinch on a touchscreen. Dragging switches FOLLOW off.

**Nuclear Escalation maps.** On Archipelago and Southeastern City, a third left key, **NE MAP**, appears. Press it to lay the Nuclear Escalation infrastructure map over the game's map, pinned to the same grid. Press it again to hide it. While it's on, spotted ground units and ground targets are hidden, and a fourth key changes the symbols: **NATO**, then **RUS**, then **SHAPE**.

| Site | Colour | NATO | RUS | SHAPE |
|---|---|---|---|---|
| 1st SAM site | Orange | Frame with air-defence dome and missile, marked **1** | Launcher, **ЗРК-1** | Square |
| 2nd SAM site | Orange | The same, marked **2** | Launcher, **ЗРК-2** | Diamond |
| Radar | Green | Frame with dish | Dish on a mast, **РЛС** | Triangle |
| Outpost | Blue | Frame with observation-post triangle | Flag, **ПОСТ** | Pentagon |
| Supply depot | Purple | Frame with supply bar | Box with a diagonal, **СКЛ** | Circle |
| Airfield | Yellow | Frame with aircraft | Runway in a ring, **АЭР** | Aircraft |

Once the game has drawn the airfields and spawn points, sites turn **green** for your side and **red** for the enemy's, whichever side you spawned on. On Southeastern City the split follows the front line drawn on the map. Archipelago has no front line, so each site takes the side of the nearest green or red airfield or spawn point. Until those appear, each site keeps its type colour from the table.

The game doesn't report the map name or the game mode while you play, so the app recognises these maps from the map image itself. The key therefore also appears in other modes on those two maps, and it's off until you press it.

### MAP: distance view

<img src="docs/img/map-range.png" alt="The distance view with rings around the player and numbered callouts">

| # | What it is | What it does |
|:-:|---|---|
| 1 | **RNG** | Turns this view on. Press **CBT** to go back. |
| 2 | **Range buttons** | Set the outer ring: **20**, **10**, **5** or **3 MI**, or **30**, **20**, **10** or **5 KM** in metric. |
| 3 | **Ring labels** | The distance of each ring. |
| 4 | **You** | Always at the centre, with north up. |
| 5 | **Readout** | Your grid square and the range selected. |

It starts at the widest ring. Tap a point here too, and the distance is shown in miles or kilometres.

### FLT: flight instruments

<img src="docs/img/flt-square.png" alt="The flight page in its square view with numbered callouts">

| # | What it is | What it does |
|:-:|---|---|
| 1 | **SQUARE** | The horizon fills the whole screen, as shown here. |
| 2 | **CIRCLE** | A round instrument, 90% of the screen's width. |
| 3 | **BL/BR** | Switches the horizon to blue sky and brown ground. Press again for the display colour. |
| 4 | **EXPAND** | Shows the instrument alone, without the MFD bezel. |
| 5 | **Heading** | Tape with the current heading boxed. |
| 6 | **Airspeed** | Indicated airspeed tape. |
| 7 | **Altitude** | Altitude tape. |
| 8 | **Bank** | Roll scale and pointer. |
| 9 | **Pitch** | Pitch ladder. Solid lines are nose up, dashed lines are nose down. |
| 10 | **Readouts** | Mach, G, AoA, vertical speed, radar altitude, fuel, gear, flaps and airbrake when reported. |

| CIRCLE, with BL/BR off | SQUARE, with BL/BR on |
|---|---|
| <img src="docs/img/flt-circle.png" alt="The round flight instrument on the MFD"> | <img src="docs/img/flt-bluebrown.png" alt="The square flight page with a blue and brown horizon"> |

**EXPAND** gives the instrument the whole display. Move the mouse or touch the screen to show the buttons at the bottom right (1), which fade again after a few seconds. **Esc** also leaves.

<img src="docs/img/flt-full-circle.png" width="520" alt="The expanded round instrument with SQUARE, CIRCLE and EXIT buttons">

> [!NOTE]
> Not every aircraft reports a horizon. If yours doesn't, the page says **NO ATTITUDE DATA** instead of showing a level horizon that isn't real.

### ENG: engines and fuel

<img src="docs/img/eng.png" width="620" alt="The engine page showing fuel, control surfaces and a table of engines">

Shows fuel remaining with a bar that turns amber below 30% and red below 15%, control surface positions, roll rate, and a table of every engine. Columns only appear when an engine reports them, so a jet shows no manifold pressure.

### LOG: battle log

<img src="docs/img/log.png" width="620" alt="The log page showing objectives and battle messages">

Mission objectives at the top, then battle messages and chat for the current match. Kills show in red and awards are dimmed.

### RAW: everything the game sends

<img src="docs/img/raw.png" width="620" alt="The raw page with a filter box and save button, numbered 1 and 2">

| # | What it is | What it does |
|:-:|---|---|
| 1 | **Filter** | Type to narrow the list. |
| 2 | **SAVE SNAPSHOT** | Saves all current data to a file. Attach it to a bug report. |

---

<a id="settings"></a>

## Display settings

| White | Green | Blue |
|---|---|---|
| <img src="docs/img/color-white.png" alt="The flight page in white"> | <img src="docs/img/color-green.png" alt="The flight page in green"> | <img src="docs/img/color-blue.png" alt="The flight page in blue"> |

Press the **colour** button (7) or either side of the **SYM** rocker (13). Red and amber stay reserved for warnings in every colour.

| Unit | Imperial (**IMP**) | Metric (**MET**) |
|---|---|---|
| Airspeed | knots | km/h |
| Altitude | feet | metres |
| Climb rate | feet per minute | metres per second |
| Fuel and thrust | pounds | kilograms |
| Temperature | °F | °C |
| Distances | feet and statute miles | metres and kilometres |
| Range rings | 3, 5, 10, 20 miles | 5, 10, 20, 30 km |

Colour, units, brightness, contrast, text size and the FLT view are remembered separately on each device. You can also set colour and units in a bookmark, for example `?color=blue&units=metric`.

---

<a id="troubleshooting"></a>

## Troubleshooting

Find your symptom below and follow the steps in order.

<a id="ts-no-game"></a>

### 1. It says NO GAME

<img src="docs/img/no-game.png" width="620" alt="The MFD with NO GAME in the status bar">

**Cause:** the app can't reach War Thunder's local API.

1. Check that War Thunder is running. The app reconnects by itself as soon as the game is up.
2. With the game running, open **http://localhost:8111** in a browser. You should see the game's own map page.
3. If that page doesn't load, restart War Thunder.
4. If it loads but the app still says NO GAME, close the console window and start `WtMfd.exe` again.

### 2. It says IN GAME and there's no map

**Cause:** the game only sends map and flight data once you've spawned.

1. Spawn in. The status turns to **LINKED**.
2. If the map stays empty after spawning, press **FIT**.

<a id="ts-other-pc"></a>

### 3. Another PC or tablet can't open it

**Cause:** the app only answers its own PC unless told otherwise, or the firewall is blocking it.

1. Close the app and start it with `.\WtMfd.exe --lan`.
2. Use the address the console prints, including `:8112`.
3. Check that both devices are on the same network. Guest Wi-Fi often blocks devices from reaching each other.
4. Still blocked? Run this once in an **administrator** PowerShell on the gaming PC:
   ```powershell
   New-NetFirewallRule -DisplayName "WT MFD" -Direction Inbound -Protocol TCP -LocalPort 8112 -Action Allow
   ```

### 4. The page won't load on the gaming PC

1. Check that the console window is still open. Closing it stops the app.
2. If the console closed straight away, port 8112 may be in use. In a terminal, run:
   ```
   .\WtMfd.exe --port 8120
   ```
   Then open **http://localhost:8120**.

### 5. A button from this guide is missing

1. Press **Ctrl + F5** to force a full reload, in case the browser kept an old copy.
2. Close the console window and start the newest `WtMfd.exe`.

### 6. The horizon says NO ATTITUDE DATA

**Cause:** that aircraft doesn't report a horizon to the API. Heading and tapes still work when the game sends them. Nothing is wrong.

### 7. The game feels slower with the app running

1. Lower the update rate: `.\WtMfd.exe --rate 5`.
2. Close spare MFD pages and browser tabs.

> [!NOTE]
> Still stuck? Open **RAW**, press **SAVE SNAPSHOT**, and include the file, and what you pressed, when you ask for help.

---

<a id="reference"></a>

## Reference

### Command-line options

```
--port <n>        Port for the MFD (default 8112)
--lan             Also serve other devices on your network
--game <url>      War Thunder API address (default http://127.0.0.1:8111)
--rate <hz>       Flight data rate, 1-20 (default 10)
--demo            Run on simulated flight data, no game needed
--no-browser      Don't open a browser on start
--help            Show this list
```

### Known limits

The game's API doesn't report these, so the app can't show them:

- **Radar and RWR.** Nothing in the API or the game's own web pages carries them.
- **Missiles and bombs on the map.** Only what the game's own map shows appears here.

`Engine overheated` in the battle log usually arrives at the moment you crash or are shot down. Treat it as a result, not an early warning.

Grid letters follow the game's reported battle area, but they haven't been compared square by square with the in-game map.

<a id="fair-play"></a>

### Fair play

WT MFD reads `localhost:8111`, the web API the game publishes for its own browser map. It can only show what that API reports, and it keeps no history of other players' positions. It never changes game files, reads game memory, injects anything or sends input.

Moderators have been quoted on the War Thunder forum as generally fine with displaying localhost data, but that's secondhand. No published Gaijin rule on third-party displays was found, so use it at your own discretion.

War Thunder and its logo are trademarks of Gaijin. This project isn't affiliated with Gaijin.

<details>
<summary><b>How it works</b> (for the curious and for developers)</summary>

#### Build and test

Requires the .NET 8 SDK.

```
dotnet run --project src/WtMfd -- --demo
dotnet test
dotnet publish src/WtMfd -c Release -r win-x64 --self-contained -p:PublishSingleFile=true -p:EnableCompressionInSingleFile=true -o publish
```

<a id="build-android"></a>

#### Build the Android app

Requires Android Studio with the Android 15 (API 35) platform and build-tools installed. In PowerShell:

```
.\android\build.ps1
```

This writes `publish\WtMfd.apk`. The first build creates a signing key in `android\signing`, which git ignores. Keep it private and backed up: a phone only accepts an update signed with the same key. For an update, raise the version, for example `-VersionName 1.1 -VersionCode 2`.

The app is a full-screen web view of the same page the PC serves, so it has no copy of the UI to keep in step.

#### Data flow

`TelemetryHub` polls the game once, however many screens are open, and pushes to browsers over server-sent events: flight data at `--rate`, everything else at 2 Hz like the game's own map page. The UI is plain ES modules with no build step, embedded in the exe.

#### Game API notes

There is no official spec. The game's page at `http://localhost:8111` is the best reference, but live data shows more than it uses:

- `map_obj.json` is an empty body when there is no map.
- `map_info.grid_zero` and `grid_size` give the battle area, which can be much smaller than the map image. `grid_zero` is the top-left corner in world metres, with Y up. The game's web page ignores these and grids the whole image, so its letters differ from ours.
- `hudmsg` repeats player events as raw keys (`Name td! kd?NET_...`) and keeps the previous match. Its ids have gaps.
- `-1` in `indicators` means the aircraft lacks the feature (seen on `ircm` and `first_stage_ammo`).
- `aviahorizon_roll` and `aviahorizon_pitch` have inverted signs: negative means right bank and climb.
- Objects can sit outside the 0..1 range, such as off-map airfields.
- Numbers may print as `nan` or `inf`, so `GameJson` tolerates non-standard JSON.
- The API names neither the map nor the game mode, so Nuclear Escalation maps are recognised from the map image.

#### Files

```
src/WtMfd/Program.cs                Server, routes and start-up
src/WtMfd/AppOptions.cs             Command-line options
src/WtMfd/Telemetry/TelemetryHub.cs Polls the game, pushes to screens
src/WtMfd/Telemetry/GameJson.cs     Reads the game's non-standard JSON
src/WtMfd/Telemetry/MessageLog.cs   Battle feed cursors and history
src/WtMfd/Telemetry/DemoGameSource.cs  Simulated data for --demo
src/WtMfd/wwwroot/index.html        Page shell
src/WtMfd/wwwroot/style.css         MFD styling and layouts
src/WtMfd/wwwroot/js/main.js        Panes, buttons, layouts, expanded view
src/WtMfd/wwwroot/js/store.js       Live data from the server
src/WtMfd/wwwroot/js/theme.js       Colour and rocker settings
src/WtMfd/wwwroot/js/units.js       Imperial and metric conversion
src/WtMfd/wwwroot/js/overlays.js    Nuclear Escalation map recognition and placement
src/WtMfd/wwwroot/js/posture.js     NATO, RUS and SHAPE site symbols
src/WtMfd/wwwroot/js/pages/         One file per page
src/WtMfd/wwwroot/overlays/         Nuclear Escalation maps and site positions
tests/WtMfd.Tests/                  Unit tests
android/                            Android app and its build script
docs/img/                           Pictures used in this guide
```

</details>

<p align="center"><sub>Unofficial fan project · War Thunder is a trademark of Gaijin</sub></p>
