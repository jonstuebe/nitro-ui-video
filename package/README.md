# nitro-ui-video

Video playback for NitroUI apps on iOS and Android: a `VideoView` for MP4 and HLS, on AVPlayer and Media3 ExoPlayer.

Modelled on [`expo-video`](https://docs.expo.dev/versions/latest/sdk/video/)'s `VideoView` and `VideoPlayer`, with a plain React API: the view owns its player, and props say what plays and how.

## Platforms

| Platform | Minimum | Built on |
| --- | --- | --- |
| iOS | 16.0 | AVFoundation `AVPlayer` in an AVKit `AVPlayerViewController` |
| Android | 8.0 (API 26) | [Media3](https://developer.android.com/media/media3) 1.9.1 ExoPlayer (with HLS) in a `PlayerView` |

Requires NitroUI 0.3 (`nitro-ui-renderer` >= 0.3.0), `nitro-core` 1.0 alpha and React 19.

## Install

```sh
bun add nitro-ui-video
# or
npm install nitro-ui-video
```

Then link the native module and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

`nitro-ui prepare` links every dependency whose `nitro.json` is a bare Nitro module, so nothing else needs registering. Media3 comes in through Gradle (Google Maven) on the first Android build.

## Native setup

No Info.plist keys, entitlements, delegates or activity initializers are needed.

### Android: `android/app/src/main/AndroidManifest.xml`

For `https://` and `http://` sources. The NitroUI starter already declares it:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET" />
  ...
</manifest>
```

### Plain `http://` sources (optional)

Prefer `https://`. A plain `http://` URL also needs:

- iOS, `ios/<App>/Info.plist`: an App Transport Security exception, for example for one host:

  ```xml
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSExceptionDomains</key>
    <dict>
      <key>example.com</key>
      <dict>
        <key>NSExceptionAllowsInsecureHTTPLoads</key>
        <true/>
      </dict>
    </dict>
  </dict>
  ```

  Merge it into the starter's existing `NSAppTransportSecurity` dictionary (which holds `NSAllowsLocalNetworking`) rather than adding a second key.

- Android: cleartext traffic, with `android:usesCleartextTraffic="true"` on `<application>` or a network security config.

### Sound

On iOS the first unmuted play sets the shared `AVAudioSession` to the `.playback` category (mode `.moviePlayback`) and activates it, so sound plays with the ringer switched off, as expo-video does. A muted video leaves the audio session alone. If your app manages its own audio session, set it before playing. On Android an unmuted video takes audio focus (pausing other apps' audio); a muted one doesn't.

Background playback, Picture in Picture and lock-screen controls are not supported, so no `UIBackgroundModes` or foreground service is needed.

## Usage

```tsx
import { useRef, useState } from 'react'
import { VideoView, VideoError, type VideoViewHandle } from 'nitro-ui-video'

export function Player() {
  const video = useRef<VideoViewHandle>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)

  return (
    <VideoView
      ref={video}
      // A size is required: a width with an aspect ratio, a height, or flex.
      layout={{ width: '100%', aspectRatio: 16 / 9 }}
      style={{ cornerRadius: 12 }}
      source="https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8"
      playing={playing}
      // The native controls, the end and errors change it too: follow them.
      onPlayingChange={setPlaying}
      onTimeUpdate={({ currentTime }) => setTime(currentTime)}
      onError={(error) => console.warn(error.code, error.message)}
    />
  )
}

// Elsewhere, with the ref:
try {
  const reached = await video.current?.seekTo(30)
} catch (error) {
  if (error instanceof VideoError && error.code === 'NOT_LOADED') {
    // Not loaded yet, failed, or off screen.
  }
}
```

### Sizing

The view has no intrinsic size. Give it a `height`, `flex`, or a `width` together with an `aspectRatio`. `aspectRatio` alone isn't enough: NitroUI's layout doesn't derive a height from an aspect ratio and a stretched width, so `{ aspectRatio: 16 / 9 }` without `width` lays the view out 0 points tall (it plays, unseen). Use `{ width: '100%', aspectRatio: 16 / 9 }`.

## API

### `<VideoView />`

Takes NitroUI's shared view props (`layout`, `style`, `gestureRecognizers`, `isUserInteractionEnabled`) and these. It takes no children.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `source` | `string \| null` | — | An `https://` (or `http://`, `file://`) URL of an MP4 or an HLS (`.m3u8`) stream. A new source starts from the beginning; `null`/`undefined` shows nothing. |
| `playing` | `boolean` | `false` | Whether it should play. Playing again after the end starts over. |
| `muted` | `boolean` | `false` | |
| `loop` | `boolean` | `false` | Starts over at the end, after `onPlayToEnd`. |
| `nativeControls` | `boolean` | `true` | The platform's play, pause and scrubbing controls. |
| `contentFit` | `'contain' \| 'cover' \| 'fill'` | `'contain'` | The whole picture letterboxed; filling the view cropped; or stretched. |
| `timeUpdateInterval` | `number` | `1` | Seconds between `onTimeUpdate` calls while playing; `0` turns them off. Without an `onTimeUpdate` handler there are none. |
| `onStatusChange` | `(status: VideoStatus) => void` | | `idle` (no source, or off screen), `loading` (opening or buffering) or `readyToPlay`. |
| `onError` | `(error: VideoError) => void` | | The source couldn't load or play. The player stays stopped until `source` changes. |
| `onPlayingChange` | `(isPlaying: boolean) => void` | | It started or stopped playing: by `playing`, the native controls, the end, an error or leaving the screen. |
| `onTimeUpdate` | `(update: VideoTimeUpdate) => void` | | At the interval while playing, once after loading (with the duration), after each seek, and where it stops. |
| `onPlayToEnd` | `() => void` | | Playback reached the end; with `loop`, at the end of each pass. |
| `ref` | `Ref<VideoViewHandle>` | | For `seekTo`. |

**Lifetime.** The player exists while the view is in a window. Covering its screen (a pushed screen, a modal) or unmounting releases the player and reports `idle` and `onPlayingChange(false)`; coming back opens the source again at the same time. Keep your `playing` state in step through `onPlayingChange`.

### `VideoViewHandle`

```ts
interface VideoViewHandle {
  seekTo(seconds: number): Promise<number>
}
```

`seekTo` seeks to `seconds`, clamped to the video, and resolves with the time reached: exactly on iOS, the time asked for on Android (ExoPlayer shows the nearest frame). It rejects with a `VideoError`: `NOT_LOADED` before the video has loaded, after an error or off screen; `SEEK_CANCELLED` when another seek, a new source or leaving the screen replaces it (iOS).

### `VideoError`

```ts
class VideoError extends Error {
  readonly code: VideoErrorCode
}
type VideoErrorCode = 'INVALID_SOURCE' | 'PLAYBACK_FAILED' | 'NOT_LOADED' | 'SEEK_CANCELLED'
```

| Code | From | |
| --- | --- | --- |
| `INVALID_SOURCE` | `onError` | `source` isn't an `https://`, `http://` or `file://` URL. |
| `PLAYBACK_FAILED` | `onError` | The source couldn't load or play: an HTTP error, no network, an unsupported format. `message` is the platform's, with the underlying cause where there is one. |
| `NOT_LOADED` | `seekTo` | The video hasn't loaded, has failed, or isn't on screen. |
| `SEEK_CANCELLED` | `seekTo` | Replaced by another seek, a new source or leaving the screen before it finished. |

### Types

```ts
type VideoContentFit = 'contain' | 'cover' | 'fill'
type VideoStatus = 'idle' | 'loading' | 'readyToPlay'
interface VideoTimeUpdate {
  currentTime: number      // seconds
  duration: number         // 0 until loaded, and for live streams
  bufferedPosition: number // end of the buffered range ahead of currentTime
}
```

All are exported, with `VideoViewProps`, `VideoViewHandle`, `VideoError` and `VideoErrorCode`.

## Platform differences and limitations

- **Seeking.** iOS seeks exactly and resolves when the seek lands; a second seek rejects the first with `SEEK_CANCELLED`. Android applies the seek at once, resolves with the time asked for, and shows the nearest frame ExoPlayer picks.
- **Native controls.** iOS shows AVKit's controls. The `AVPlayerViewController` is added as a child of the nearest view controller while the view is in a window (addChild, then add its view, then didMove): without that containment, or with the view added first, iOS draws the picture but never builds the controls. Android shows Media3's `PlayerView` controller.
- **Rounded corners.** `style.cornerRadius` clips the picture on both platforms. Android draws on a `TextureView` so the outline clips it (a `SurfaceView` would ignore it); the view always clips to its outline, whatever `overflow` says.
- **Buffering.** Android shows a spinner while buffering during playback; iOS's controls show their own.
- **Errors.** Messages are the platform's and differ between iOS and Android; switch on `code`, not `message`.
- **Not supported:** Picture in Picture, fullscreen, background playback, lock-screen / Now Playing controls, playback rate, volume levels other than muted, subtitle and audio track selection, DRM, and request headers. The player is owned by one view, so it can't be shared between views or moved between screens without reopening.
- **Off screen.** The player is released whenever the view leaves the window, including when another screen covers it in a stack, and reopened (with a new network request) when it comes back.

## Expo equivalent

This package covers the core of [`expo-video`](https://docs.expo.dev/versions/latest/sdk/video/): its `VideoView` with `nativeControls` and `contentFit`, and the `VideoPlayer`'s `play`/`pause` (here the `playing` prop), `muted`, `loop`, `status` (`idle`, `loading`, `readyToPlay`; `error` comes through `onError`), `timeUpdate`, `playToEnd` and seeking (`seekTo` instead of setting `currentTime`). There is no separate player object: the view owns it, so `useVideoPlayer` has no counterpart.

## License

MIT © 2026 Jon Stuebe
