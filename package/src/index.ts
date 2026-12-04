import { createElement, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { VideoView as NativeVideoView } from './VideoView.nitro'
import type { VideoContentFit, VideoStatus, VideoTimeUpdate } from './types/VideoTypes'

export type { VideoContentFit, VideoStatus, VideoTimeUpdate }

// Errors

/**
 * - `INVALID_SOURCE`: `source` isn't an `https://`, `http://` or `file://` URL.
 * - `PLAYBACK_FAILED`: the source couldn't load or play (an HTTP error, no
 *   network, an unsupported format). The message is the platform's.
 * - `NOT_LOADED`: `seekTo` was called before the video loaded, after it
 *   failed, or while the view is off screen.
 * - `SEEK_CANCELLED`: another seek, a new source or leaving the screen
 *   replaced the seek before it finished (iOS only; Android seeks at once).
 */
export type VideoErrorCode = 'INVALID_SOURCE' | 'PLAYBACK_FAILED' | 'NOT_LOADED' | 'SEEK_CANCELLED'

/** Passed to `onError`, and the rejection of `seekTo`. */
export class VideoError extends Error {
  readonly code: VideoErrorCode

  constructor(code: VideoErrorCode, message: string) {
    super(message)
    this.name = 'VideoError'
    this.code = code
  }
}

const playbackError = (message: string): VideoError =>
  new VideoError(message.includes("isn't an http(s) or file URL") ? 'INVALID_SOURCE' : 'PLAYBACK_FAILED', message)

/**
 * The native error's own message. Nitro prefixes it with the method
 * (`VideoView.seekTo(...): `) on iOS; on Android it's the exception's whole
 * description, its class name and stack trace included.
 */
const seekError = (error: unknown): VideoError => {
  const raw = error instanceof Error ? error.message : String(error)
  const message = (raw.split('\n')[0] ?? raw)
    .replace(/^VideoView\.seekTo\(.*?\):\s*/, '')
    .replace(/^[\w.$]+(Exception|Error):\s*/, '')
  return new VideoError(message.includes("hasn't loaded") ? 'NOT_LOADED' : 'SEEK_CANCELLED', message)
}

// Props

/** Commands on a mounted `VideoView`, through its `ref`. */
export interface VideoViewHandle {
  /**
   * Seeks to `seconds`, clamped to the video, and resolves with the time
   * reached: exactly on iOS, the time asked for on Android (ExoPlayer shows
   * the nearest frame). Rejects with a `VideoError`: `NOT_LOADED` before the
   * video has loaded, `SEEK_CANCELLED` when another seek, a new source or
   * leaving the screen replaces it.
   */
  seekTo(seconds: number): Promise<number>
}

/** `VideoView`'s props: NitroUI's `layout` and `style`, what to play and how, and events. */
export interface VideoViewProps extends Omit<SharedViewProps, 'children'> {
  /**
   * An `https://` (or `http://`, `file://`) URL of an MP4 or an HLS
   * (`.m3u8`) stream. A new source starts from the beginning; `null` or
   * `undefined` shows nothing.
   */
  source?: string | null
  /** Whether it should play. Defaults to `false`. Playing again after the end starts over. */
  playing?: boolean
  /** Defaults to `false`. */
  muted?: boolean
  /** Starts over at the end, after `onPlayToEnd`. Defaults to `false`. */
  loop?: boolean
  /** The platform's play, pause and scrubbing controls. Defaults to `true`. */
  nativeControls?: boolean
  /**
   * How the picture fills the view, as expo-video's `contentFit`:
   * - `contain` (default): the whole picture, letterboxed.
   * - `cover`: fills the view, cropping the picture's edges.
   * - `fill`: fills the view, stretching the picture.
   */
  contentFit?: VideoContentFit
  /**
   * Seconds between `onTimeUpdate` calls while playing. Defaults to 1; 0
   * turns them off. Without an `onTimeUpdate` handler there are none.
   */
  timeUpdateInterval?: number
  /**
   * `idle` (no source, or off screen: the player is released there),
   * `loading` (opening the source, or buffering) or `readyToPlay`.
   * After `onError`, the next status is always reported.
   */
  onStatusChange?: (status: VideoStatus) => void
  /** The source couldn't load or play. The player stays stopped until the source changes. */
  onError?: (error: VideoError) => void
  /**
   * It started or stopped playing: by the `playing` prop, the native
   * controls, reaching the end, an error or leaving the screen. Keep your
   * `playing` state in step with it.
   */
  onPlayingChange?: (isPlaying: boolean) => void
  /**
   * At `timeUpdateInterval` while playing, once the source has loaded (with
   * its duration), after each seek, and where it stops.
   */
  onTimeUpdate?: (update: VideoTimeUpdate) => void
  /** Playback reached the end; with `loop`, at the end of each pass. */
  onPlayToEnd?: () => void
  /** A `VideoViewHandle`, for `seekTo`. */
  ref?: Ref<VideoViewHandle>
}

// Native view

interface NativeProps extends Omit<SharedViewProps, 'children'> {
  source: string | undefined
  playing: boolean
  muted: boolean
  loop: boolean
  nativeControls: boolean
  contentFit: VideoContentFit
  timeUpdateInterval: number
  onStatusChange: ((status: VideoStatus) => void) | undefined
  onError: ((message: string) => void) | undefined
  onPlayingChange: ((isPlaying: boolean) => void) | undefined
  onTimeUpdate: ((update: VideoTimeUpdate) => void) | undefined
  onPlayToEnd: (() => void) | undefined
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    NitroUIVideoView: { view: NativeVideoView; props: NativeProps }
  }
}

const NativeVideoViewHost = registerView(
  'NitroUIVideoView',
  () => {
    const view = new NativeVideoView()
    // Native ticks every second until told otherwise; the first props set the real interval.
    view.timeUpdateInterval = 0
    return view
  },
  {
    ...viewPropsSetters,
    source: (view, source) => {
      if (view.source !== source) view.source = source
    },
    playing: (view, playing) => {
      view.playing = playing ?? false
    },
    muted: (view, muted) => {
      view.muted = muted ?? false
    },
    loop: (view, loop) => {
      view.loop = loop ?? false
    },
    nativeControls: (view, shown) => {
      view.nativeControls = shown ?? true
    },
    contentFit: (view, fit) => {
      view.contentFit = fit ?? 'contain'
    },
    timeUpdateInterval: (view, seconds) => {
      view.timeUpdateInterval = seconds ?? 0
    },
    onStatusChange: (view, callback) => {
      view.onStatusChange = callback
    },
    onError: (view, callback) => {
      view.onError = callback
    },
    onPlayingChange: (view, callback) => {
      view.onPlayingChange = callback
    },
    onTimeUpdate: (view, callback) => {
      view.onTimeUpdate =
        callback === undefined
          ? undefined
          : ({ currentTime, duration, bufferedPosition }) => callback({ currentTime, duration, bufferedPosition })
    },
    onPlayToEnd: (view, callback) => {
      view.onPlayToEnd = callback
    },
  },
)

// Component

/**
 * A video player: AVPlayer in an AVPlayerViewController on iOS, Media3
 * ExoPlayer in a `PlayerView` on Android. Modelled on expo-video's
 * `VideoView`, with the player owned by the view and driven by props.
 *
 * The player exists while the view is in a window: covering or leaving its
 * screen releases it, and coming back opens the source again at the same
 * time. It has no intrinsic size: give it a `height`, `flex`, or a `width`
 * together with an `aspectRatio`, such as `{ width: '100%', aspectRatio: 16 / 9 }`.
 */
export function VideoView({
  source,
  playing,
  muted,
  loop,
  nativeControls,
  contentFit,
  timeUpdateInterval,
  onError,
  onTimeUpdate,
  onStatusChange,
  onPlayingChange,
  onPlayToEnd,
  ref,
  ...props
}: VideoViewProps) {
  const native = useRef<NativeVideoView>(null)
  useImperativeHandle(
    ref,
    () => ({
      seekTo: async (seconds: number) => {
        const view = native.current
        if (view === null) throw new VideoError('NOT_LOADED', "The video isn't mounted, so it can't seek.")
        try {
          return await view.seekTo(seconds)
        } catch (error) {
          throw seekError(error)
        }
      },
    }),
    [],
  )
  const nativeOnError = useMemo(
    () => (onError === undefined ? undefined : (message: string) => onError(playbackError(message))),
    [onError],
  )
  return createElement(NativeVideoViewHost, {
    ...props,
    ref: native,
    source: source ?? undefined,
    playing: playing ?? false,
    muted: muted ?? false,
    loop: loop ?? false,
    nativeControls: nativeControls ?? true,
    contentFit: contentFit ?? 'contain',
    // Native only ticks while someone listens.
    timeUpdateInterval: onTimeUpdate === undefined ? 0 : Math.max(timeUpdateInterval ?? 1, 0),
    onStatusChange,
    onError: nativeOnError,
    onPlayingChange,
    onTimeUpdate,
    onPlayToEnd,
  })
}
