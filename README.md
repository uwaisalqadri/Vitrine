# Vitrine

One page that shows and drives every running iOS simulator and Android emulator on this Mac. Streaming and input come from [baguette](https://github.com/tddworks/baguette), and iOS simulators boot lighter through SimSlim.

![Vitrine streaming iOS simulators and an Android emulator side by side](docs/screenshot.webp)

## What it does

- A live grid of every booted iOS simulator and running Android emulator. The tile you point at streams at up to 60 fps, the others at 15 fps.
- Click to tap, drag to swipe, hold to long press. Click a screen, then type.
- Home, lock, app switcher, back (Android), rotate, focus and shut down on every tile.
- The eye button opens one device large on its own, still fully usable, at full frame rate. Close or the eye button puts it back in the grid. Esc works too, unless you last clicked the screen, since keys then go to the device.
- Boot any simulator or emulator from the page. iOS simulators boot through SimSlim, which turns off background services they don't need (about 4 GB down to about 1 GB each). Web services stay on, so deep links and universal links keep working.
- Open one deep link on many devices at once from Open link, with a checkbox per device.
- Rearrange the tiles with the grip button (six dots) next to Open link: drag a tile where you want it, or focus it and use the left and right arrow keys. Screens ignore input while the layout is unlocked, so press the check to finish. The order is saved in the browser.
- Each iOS tile shows whether it runs slim or stock, and how much memory it uses. On iOS 18.5 or newer, click the Slim or Stock tag to switch. That restarts the simulator, and slimming stays on for later boots until you switch it back.

## Quick start

On a Mac with Xcode, an iOS Simulator runtime and Node.js 20 or newer:

```bash
brew install baguette && npx -y github:uwaisalqadri/Vitrine
```

Then open http://127.0.0.1:4545. Vitrine starts `baguette serve` itself when nothing answers on port 8421. To start it again later, `npx -y github:uwaisalqadri/Vitrine` is enough.

Use `github:uwaisalqadri/Vitrine`, not `npx vitrine`, which would run an unrelated package from the npm registry.

## Optional

- For Android: the Android SDK at `~/Library/Android/sdk` and an emulator
- For slimming: MobAI, which installs SimSlim at `~/Library/Application Support/mobai/bin/simslim`. Without it, simulators boot as they are.

## Working on Vitrine

```bash
git clone https://github.com/uwaisalqadri/Vitrine.git && cd Vitrine && npm start
```

There are no npm dependencies, so there is nothing to install.

## How it works

- `server.mjs` serves `index.html` and forwards every other request and WebSocket to baguette on 127.0.0.1:8421. baguette only accepts its own origin, so the server rewrites `Host` and `Origin`, and refuses any request whose `Origin` is another site. That check is what stops other websites from driving your simulators, so keep it.
- The page uses baguette's own browser modules (`StreamSession`, `Transport`, `Screen`, `Keyboard`) for frames and gestures. iOS streams MJPEG. Android streams H.264, because baguette's MJPEG tops out near 28 fps on the emulator.
- `POST /deck/boot?id=<udid>&slim=1` runs `simslim on <udid> --except web`. Runtimes before iOS 18.5 can't keep that setting, so those boot as they are. Vitrine never uses `simslim on --no-reboot`: it stops services under a running simulator, and baguette's next stream to that simulator then hangs every stream.
- `POST /deck/openurl?id=<avd>&url=<link>` opens links on Android with `adb shell am start`, since baguette's open-URL route doesn't support emulators. iOS links go through baguette's own route.
- `POST /deck/rotate?id=<avd>` turns the emulator with `adb emu rotate`, since baguette has no orientation control for Android.
- `GET /deck/slim` returns `simslim list --json --booted` for the slim tags.
- `POST /deck/slim?id=<udid>&on=1` runs `simslim on <udid> --except web`, and `on=0` runs `simslim off <udid>`. Both restart a booted simulator, so the tile closes its stream first and opens a new one once SimSlim is done.

## Good to know

- Physical devices are left out on purpose.
- The page assumes portrait when it loads. If a simulator was left in landscape, press Rotate once to line the tile up.
- On iOS, an https link opens Safari unless an app claims the domain, and then iOS asks before it opens the app. Use the app's own scheme for unattended runs.
- A simulator slimmed on iOS 18.5 or newer stays slim on later boots. `simslim off <udid>` restores stock.

## Credits

- [baguette](https://github.com/tddworks/baguette) by tddworks (Apache-2.0) does the capture, streaming and input.
- SimSlim ships with MobAI.

## License

MIT, see [LICENSE](LICENSE).
