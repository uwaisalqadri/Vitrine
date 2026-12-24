# Vitrine

One page that shows and controls every running iOS simulator and Android emulator on your Mac. Streaming and input come from [baguette](https://github.com/tddworks/baguette), and iOS simulators boot lighter through SimSlim.

![Vitrine streaming iOS simulators and an Android emulator side by side](docs/screenshot.webp)

## Quick start

You need Xcode with an iOS Simulator runtime, and Node.js 20 or newer.

```bash
brew install baguette && npx -y github:uwaisalqadri/Vitrine
```

Open http://127.0.0.1:4545. Vitrine starts `baguette serve` itself. Next time, `npx -y github:uwaisalqadri/Vitrine` is enough. Keep the `github:uwaisalqadri/Vitrine` part, because bare `npx vitrine` is an unrelated npm package.

For Android, add the Android SDK at `~/Library/Android/sdk` and an emulator. For slimming, install MobAI, which puts SimSlim at `~/Library/Application Support/mobai/bin/simslim`. Without it, simulators boot as they are.

## What it does

- A live grid of every running simulator and emulator. The tile under your pointer streams at up to 60 fps, the rest at 15.
- Click to tap, drag to swipe, hold to long press. Click a screen, then type.
- Every tile has home, lock, app switcher, back (Android), rotate, focus and shut down.
- The eye button opens one device large on its own. Esc won't close it while the screen has focus, since keys go to the device.
- Boot any device from the page. iOS simulators boot through SimSlim, which cuts memory from about 4 GB to about 1 GB each and keeps deep links working.
- Open link sends one deep link to several devices at once.
- The grip button (six dots) unlocks the layout so you can drag tiles around. Press the check to lock it again.
- Each iOS tile shows slim or stock and its memory use. On iOS 18.5 or newer, click that tag to switch. The simulator restarts.

## Development

```bash
git clone https://github.com/uwaisalqadri/Vitrine.git && cd Vitrine && npm start
```

There are no npm dependencies.

## How it works

`server.mjs` serves `index.html` and forwards everything else, WebSockets included, to baguette on 127.0.0.1:8421. It rewrites `Host` and `Origin` for baguette and refuses requests from other sites. Keep that check, since it stops other websites from driving your simulators.

iOS streams MJPEG. Android streams H.264, because baguette's MJPEG tops out near 28 fps on the emulator.

The server adds a few routes baguette doesn't have:

| Route | Runs |
|---|---|
| `POST /deck/boot?id=<udid>&slim=1` | `simslim on <udid> --except web`. Before iOS 18.5 the simulator boots as is. |
| `POST /deck/slim?id=<udid>&on=1` | `simslim on <udid> --except web`, or `simslim off <udid>` with `on=0` |
| `GET /deck/slim` | `simslim list --json --booted`, for the slim tags |
| `POST /deck/openurl?id=<avd>&url=<link>` | `adb shell am start`, since baguette can't open links on emulators |
| `POST /deck/rotate?id=<avd>` | `adb emu rotate` |

Never use `simslim on --no-reboot`. It stops services under a running simulator, and the next baguette stream to it hangs every stream.

## Good to know

- Physical devices are left out on purpose.
- The page assumes portrait on load. Press Rotate once if a simulator was left in landscape.
- On iOS, an https link opens Safari unless an app claims the domain. Use the app's own scheme for unattended runs.

## Credits

- [baguette](https://github.com/tddworks/baguette) by tddworks (Apache-2.0) handles capture, streaming and input.
- SimSlim ships with MobAI.

## License

MIT, see [LICENSE](LICENSE).
