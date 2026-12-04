# Changelog

## 0.1.0 — initial release

- `<VideoView>`: plays an `https://`, `http://` or `file://` MP4 or HLS stream, on AVPlayer in an `AVPlayerViewController` (iOS 16+) and Media3 1.9.1 ExoPlayer in a `PlayerView` (Android 8.0 / API 26+).
- Props `source`, `playing`, `muted`, `loop`, `nativeControls`, `contentFit` (`contain`, `cover`, `fill`) and `timeUpdateInterval`; events `onStatusChange`, `onError`, `onPlayingChange`, `onTimeUpdate` and `onPlayToEnd`.
- `seekTo(seconds)` through the view's `ref` (`VideoViewHandle`), resolving with the time reached.
- Typed `VideoError` with `code`: `INVALID_SOURCE`, `PLAYBACK_FAILED`, `NOT_LOADED`, `SEEK_CANCELLED`.
- The player exists while the view is in a window, and reopens at the same time when it comes back.
- iOS native controls show: the player controller is contained in the nearest view controller (addChild, add view, didMove). Rounded corners clip the picture on both platforms (Android draws on a `TextureView`).
