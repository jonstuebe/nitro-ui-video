# nitro-ui-video

`package/` is the published npm package; `example/` is a NitroUI app that uses it.

## Layout

- `package/src/VideoView.nitro.ts`: the Nitro spec (`VideoView`, a native view extending NitroUI's `View`, with `source`, `playing`, `muted`, `loop`, `nativeControls`, `contentFit`, `timeUpdateInterval`, five callbacks and `seekTo`). `package/src/types/VideoTypes.ts`: the spec's types.
- `package/src/index.ts`: the public API: the `VideoView` React component (registered as the `NitroUIVideoView` host), `VideoViewHandle`, `VideoError`. The Nitro view is internal.
- `package/ios/`: Swift (`HybridVideoView`, `VideoContainerView`, `VideoPlayback`). `VideoContainerView` must keep the containment order addChild → addSubview → didMove, or AVKit never builds its controls.
- `package/android/src/main/java/com/margelo/nitro/nitroui/video/`: Kotlin (`HybridVideoView`, `VideoContainer`, `VideoPlayback`), on Media3 (`package/android/build.gradle`, applied by NitroUI to its runtime library, which also adds `android/src/main/res` for the `TextureView` `PlayerView` layout).
- `package/nitrogen/generated/`: generated bindings. Committed and shipped; never edit by hand.
- `package/nitro.json`: cxxNamespace `nitroui::video`, Swift module `NitroVideo`, Kotlin package `com.margelo.nitro.nitroui.video`.

## Regenerate nitrogen

After changing the spec or `nitro.json`:

```sh
cd package
bun install
bun run specs        # nitrogen . --out nitrogen/generated
bun run typecheck
```

Commit the regenerated `nitrogen/generated/`.

## Example app

The example depends on `"nitro-ui-video": "file:../package"`. Bun copies a `file:` dependency, so reinstall after changing the package:

```sh
cd example
rm -rf node_modules/nitro-ui-video && bun install   # runs nitro-ui prepare
bun run typecheck
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

Native builds are large (about 13 GB). Remove `example/.nitro/build`, `example/.nitro/android`, `example/android/app/build`, `example/android/build`, `example/android/.gradle`, `example/ios/build` and any `VideoExample-*` DerivedData folder when done.

## Checks before a release

- `bun run typecheck` in `package/` and `example/`.
- Both native builds pass.
- `npm pack --dry-run` in `package/` lists `src/`, `ios/`, `android/`, `nitrogen/generated/`, `nitro.json`, `Package.swift`, `README.md` and `LICENSE`, and nothing else.
- `package/README.md` is a copy of the root `README.md`.
