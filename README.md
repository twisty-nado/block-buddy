# Block Buddy 0.7.0

A transparent Windows desktop pet that builds Roblox avatars from actual parts, clothing, accessories and animation assets, using RoAvatar-Renderer inside Electron.

## Start

Download **Block-Buddy-Setup-0.7.0.exe** from [GitHub Releases](https://github.com/twisty-nado/block-buddy/releases/latest), then run the installer. Start Block Buddy from the desktop or Start menu shortcut. Existing avatars, settings and the separate Roblox sign-in session are retained.

1. Enter a Roblox username or user ID and click **Load avatar**.
2. Select **R6** or **R15** to rebuild the avatar in that rig.
3. If authentication is required, click **Sign in to Roblox** and complete login on Roblox's own page. The app detects login and retries automatically. **Reload** also retries.
4. Choose **Automatic** for idle/walk switching while roaming, or select a loaded animation state.

The real avatar is the default source. Demo rigs, portraits, snapshots and GLB import remain optional sources. Changing rig affects only the desktop rendering, not the Roblox account.

## Rigs and animations

R15 loads compatible equipped animation packs and their referenced clips. R6 uses Roblox's classic animation set; R15 packs cannot simply play on its six-part skeleton. Some layered clothing and R15-only body items do not apply to R6.

Meshes, rig structures, clothing textures, accessory attachments, animation sequences and skinning are decoded locally. The renderer implements Roblox-style avatar behavior outside the engine; exact parity is not guaranteed for every new feature, optional joint, material or layered item. Denied assets produce errors. The app does not substitute a demo, portrait or generic head when an equipped asset fails to load.

## Authentication

Roblox requires authentication for many current meshes and textures, even on public avatars. The live test account's equipped dynamic head needs authentication.

The login window loads https://www.roblox.com/login with sandboxing and no Node integration or app preload. It uses a separate persistent Chromium session on this PC. Credentials and cookies are not requested in app text fields, copied from another browser, or exposed to the app renderer. The main process sends session credentials only to Roblox asset delivery; CDN requests omit credentials. The network bridge permits read requests to approved Roblox hosts and preserves format headers.

**Sign out** clears this session and the on-disk avatar cache. Authentication does not grant access to assets that the account lacks permission to download. Login, CAPTCHA and two-step verification must be completed by the user. Signed-in avatar verification covers custom heads, hair, clothing and accessories in both R6 and R15. Animation tests compare advancing track times and changing model/bone transforms, including sequence and curve animation formats.

The optional static snapshot source still uses an Open Cloud thumbnails key. It is separate from animated avatar loading and contains no animation rig.

## Controls

Grab the visible pet, flick and release to throw it. Gravity pulls it down; it bounces off the selected monitor's work-area edges and settles above the taskbar. Grab it again in midair to catch it. In settings, adjust Throw strength, Bounciness and Gravity, or disable Throw when released for ordinary dragging. With **Ragdoll during throws** enabled, the R6/R15 joints react to acceleration, spin and impacts. After settling, the buddy blends through a short get-up pose and resumes roaming when enabled. Floppiness adjusts the response. The body spins about a fixed centre without shrinking in flight. Knees and elbows use hinge limits, neutral rig alignment is preserved, and hanging limbs respond to gravity while free-falling limbs follow inertia. Screen collisions use a rotating body envelope and directional impulses to produce glancing bounces and changes in spin. This is a constrained joint simulation with approximate body-envelope collisions; individual limbs do not collide with desktop objects. With **Bump into other buddies** enabled, walking buddies separate and turn away; a fast thrown buddy transfers momentum and spin to the other character, knocking both into ragdoll. Both recover and resume roaming. Collisions use body-sized boxes with swept detection for fast throws, rather than individual limb meshes. Held buddies, paused buddies and buddies on different monitors do not collide.

Right-click the pet or tray icon for the menu. Double-click the pet or tray icon, or press Ctrl+Shift+B, for settings. Configure size, opacity, walking speed, taskbar clearance, rotation, monitor, always-on-top and full click-through. With full click-through, use the tray or shortcut. Closing settings leaves the pet running; use Quit to exit. Reset position in the tray menu returns it to its taskbar baseline.

Roaming pauses during dragging, flight and getting up, and resumes after recovery if enabled. **Random behavior** adds walking bursts, pauses, direction changes, head turns and supported gestures; use Automatic animation for this. With throwing disabled, a released pet returns to the taskbar if roaming is on, or stays where dragged if roaming is off. Changing size, monitor or taskbar clearance resets its position. Settings and the separate login session are stored in Electron's user-data directory under APPDATA.

Rendering and native-window motion use display-synced animation frames, capped at **60 fps by default** to reduce CPU, GPU and desktop compositor load. Settings also offer 90 fps, 120 fps and the display refresh rate. Fractional pixel offsets smooth slow travel. Mouse grabbing uses a stable body-sized region shared between native cursor detection and the renderer. It does not depend on animated mesh bounds or a previous hover event, and pointer capture keeps a drag active outside the window. Higher frame rates and multiple characters increase system load.

**Ctrl+Shift+P** pauses or resumes all buddies, including animations, movement and desktop sampling. The tray menu has the same control. **Pause this buddy** affects only the selected character.

## Name tags, multiple characters and desktop lighting

Each character shows its Roblox display name in Arial Regular (400), the Roblox Legacy family, above the avatar, with white text and a 2px translucent black outline. The label uses a stable anchor updated every frame, independent of animated mesh bounds. Toggle **Show Roblox name tag** in settings for the selected buddy. Tags stay upright when the body rotates. Idle head poses come from the Roblox animation; random looking turns the whole buddy without adding neck rotations. Physics overrides are restored before every animation step so a ragdoll cannot leave a tilted neck behind.

Use **Add** to create up to six independent characters. Select a buddy in **Your characters** to change its username, rig, animations, movement or appearance. Each has its own transparent window and saved settings. Double-clicking a character selects it in settings. **Remove** closes only the selected buddy; one buddy always remains.

**Desktop lighting is off by default** because screen capture may cause system stutter on some graphics drivers. Existing configurations are migrated once to lighting off and 60 fps. When enabled, it samples colours and brightness from the screen area behind each character about once every two seconds, then smoothly adjusts ambient and side lights. **Influence** controls the effect. Screen thumbnails are processed locally in memory and are never saved or uploaded. When enabled, buddies are excluded from screen capture so they do not illuminate themselves; this also hides them from screen recordings on supported Windows versions. This is screen-colour lighting, not real scene geometry, shadows or ray tracing. Disable it for recording or fixed studio lighting.

## Desktop app and updates

The settings window uses native Windows Mica with a WinUI 3-inspired layout, system light/dark colours, sidebar navigation and switches. Mica depends on Windows support; pet windows remain transparent.

The per-user NSIS installer creates desktop and Start menu shortcuts. **Updates** checks the public `twisty-nado/block-buddy` GitHub releases, downloads a newer installer, and offers **Restart and install**. Automatic checks run shortly after launch and every four hours; downloads and installation require a click. Closing settings keeps pets in the tray. Update preferences, avatar settings and the Roblox session are stored under the app's existing APPDATA directory.

In-app updates work in the installed app. The development and `win-unpacked` versions show a link to the installer instead. Windows releases are currently unsigned.

To release an update: bump the version in `package.json` and the lockfile, update `RELEASE_NOTES.md`, commit, and push a matching `vX.Y.Z` tag. GitHub Actions builds the Windows installer and publishes the installer, blockmap and `latest.yml`. Keep the app ID and package name stable so settings and authentication continue across updates.

## Development and verification

Use Node.js 22+, run `npm ci`, then `npm start`. `npm run dist` builds the Windows NSIS installer and update metadata. `npm run dist:dir` builds an unpacked development folder.

- `npm run test:ui`: light/dark settings pages, narrow layout, updater progress/restart controls and close-to-tray behavior.
- `npm test`: settings, movement and angular physics, joint limits and recovery, random behavior, colour sampling, URL validation and authenticated asset handling.
- `npm run test:shutdown`: destroys a roaming pet, sends a late renderer message, and checks the timer stops without exceptions before normal quit.
- `npm run test:features`: signed-in R15/R6 avatars and animations, throw/ragdoll/get-up/walk transitions, independent buddy windows, random states and throw collisions between buddies. Restores the original settings and writes results/screenshots to `verification-output/` in the app’s user-data folder.
- `npm run test:performance`: hidden signed-in avatar at 60 fps, no desktop captures, CPU/frame-work/event-loop measurements, and pause verification. Results are written to `verification-output/performance.json`. Hidden tests do not measure visible Windows compositor behavior.
- `npm run test:interactions`: hidden signed-in R6/R15 playback, two-buddy impact and recovery checks.
- `npm run test:motion` and `npm run test:signed-in`: signed-in R15/R6 loading, animation playback, frame pacing and ragdoll recovery checks.
- `npm run smoke` and `npm run test:avatars`: isolated demo R6/R15, Electron windows and animated GLB import checks.

Smoke tests use isolated user data and write screenshots and JSON to `smoke-output/`. They need internet access. Authenticated full-avatar verification requires signing into the app; no credentials are bundled.

## Sources and licensing

Software is GPL-3.0-only; see LICENSE and THIRD_PARTY_NOTICES.md. Roblox assets retain their ownership and permissions.

- [RoAvatar-Renderer](https://github.com/steinann/RoAvatar-Renderer)
- [Renderer documentation](https://steinann.github.io/RoAvatar-Renderer/)
- [Roblox asset authentication](https://devforum.roblox.com/t/creator-action-required-new-asset-delivery-api-endpoints-for-community-tools/3574403)
