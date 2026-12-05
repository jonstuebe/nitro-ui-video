// One screen that uses all of nitro-ui-video and shows the results: three
// sources (an MP4, an HLS stream and a broken URL), every prop as a button,
// every event written back into state, and seeks through the ref, including
// the typed failures.
import { useMemo, useRef, useState } from 'react'
import {
  type VideoContentFit,
  VideoError,
  type VideoStatus,
  VideoView,
  type VideoViewHandle,
} from 'nitro-ui-video'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'

// Public test streams: a 10-second MP4 from ExoPlayer's test media, Apple's
// HLS sample, a file that isn't there (the bucket answers 403), and a URL
// with a scheme the player doesn't take.
const sources = {
  mp4: 'https://storage.googleapis.com/exoplayer-test-media-1/mp4/android-screens-10s.mp4',
  hls: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8',
  broken: 'https://storage.googleapis.com/exoplayer-test-media-0/does-not-exist.mp4',
  badScheme: 'ftp://example.com/video.mp4',
} as const
type SourceId = keyof typeof sources
const sourceIds = Object.keys(sources) as SourceId[]
const sourceTitles: Record<SourceId, string> = { mp4: 'MP4', hls: 'HLS', broken: 'Broken', badScheme: 'ftp://' }

const fits: ReadonlyArray<VideoContentFit> = ['contain', 'cover', 'fill']

// The view's shape, so contentFit shows against 16:9 sources.
const aspects = [
  { label: '16:9', ratio: 16 / 9 },
  { label: '1:1', ratio: 1 },
  { label: '21:9', ratio: 21 / 9 },
] as const

const seconds = (value: number): string => `${value.toFixed(1)} s`

const describe = (error: unknown): string =>
  error instanceof VideoError ? `VideoError ${error.code}: ${error.message}` : String(error)

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = disabled ? () => {} : onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)', opacity: disabled ? 0.5 : 1 }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={15} color="#0a84ff">
        {label}
      </Text>
    </View>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <View layout={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{children}</View>
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 16 }}>
      {title.toUpperCase()}
    </Text>
  )
}

function Line({ text }: { text: string }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={15} color={colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

export function App() {
  const insets = useSafeAreaInsets()
  const dark = useColorScheme() === 'dark'

  const video = useRef<VideoViewHandle>(null)
  const [shown, setShown] = useState(true)
  const [source, setSource] = useState<SourceId | null>('mp4')
  const [aspect, setAspect] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [loop, setLoop] = useState(false)
  const [nativeControls, setNativeControls] = useState(true)
  const [contentFit, setContentFit] = useState<VideoContentFit>('contain')
  const [status, setStatus] = useState<VideoStatus>('idle')
  const [error, setError] = useState<string>()
  const [time, setTime] = useState({ currentTime: 0, duration: 0, bufferedPosition: 0 })
  const [ends, setEnds] = useState(0)
  const [seeking, setSeeking] = useState(false)
  const [seekResult, setSeekResult] = useState('No seek yet.')
  const [interval, setInterval_] = useState(0.5)
  const [statusLog, setStatusLog] = useState<string[]>([])
  const [playingLog, setPlayingLog] = useState<string[]>([])
  const [ticks, setTicks] = useState({ count: 0, last: 0, gap: 0 })

  // A new source starts from the beginning, paused.
  const chooseSource = (id: SourceId | null) => {
    setSource(id)
    setPlaying(false)
    setError(undefined)
    setTime({ currentTime: 0, duration: 0, bufferedPosition: 0 })
    setEnds(0)
    setStatusLog([])
    setPlayingLog([])
    setTicks({ count: 0, last: 0, gap: 0 })
  }

  // Switch source and seek right away, before the new source has loaded: NOT_LOADED.
  const switchAndSeek = (id: SourceId) => {
    chooseSource(id)
    setTimeout(() => void seekTo(2), 30)
  }

  const seekTo = async (to: number) => {
    setSeeking(true)
    try {
      const reached = await video.current!.seekTo(to)
      setSeekResult(`Seeked to ${seconds(reached)}.`)
    } catch (e) {
      setSeekResult(`Couldn't seek: ${describe(e)}`)
    } finally {
      setSeeking(false)
    }
  }

  // Two seeks at once: on iOS the first is replaced (SEEK_CANCELLED).
  const seekTwice = async () => {
    const first = video.current!.seekTo(1).then(
      (t) => `first reached ${seconds(t)}`,
      (e: unknown) => `first: ${describe(e)}`,
    )
    const second = video.current!.seekTo(3).then(
      (t) => `second reached ${seconds(t)}`,
      (e: unknown) => `second: ${describe(e)}`,
    )
    setSeekResult((await Promise.all([first, second])).join('; '))
  }

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: dark ? 'black' : '#f2f2f7' }}>
      <ScrollViewContent
        layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 8 }}
      >
        <Text fontSize={28} color={dark ? 'white' : 'black'}>
          nitro-ui-video
        </Text>
        <Text fontSize={15} color={0x8e8e93ff}>
          AVPlayer on iOS, Media3 ExoPlayer on Android. The buttons set state; the player's events write back into it.
        </Text>

        <Section title="Source" />
        <Row>
          {sourceIds.map((id) => (
            <Button key={id} label={`${id === source ? '● ' : ''}${sourceTitles[id]}`} onPress={() => chooseSource(id)} />
          ))}
        </Row>
        <Row>
          <Button label={`${source === null ? '● ' : ''}No source (null)`} onPress={() => chooseSource(null)} />
          <Button
            label={`Shape: ${aspects[aspect]!.label}`}
            onPress={() => setAspect((a) => (a + 1) % aspects.length)}
          />
        </Row>

        {shown && (
          <VideoView
            ref={video}
            // A definite width: NitroUI's layout doesn't derive a height from
            // aspectRatio and a stretched width alone.
            layout={{ width: '100%', aspectRatio: aspects[aspect]!.ratio }}
            style={{ cornerRadius: 12 }}
            source={source === null ? null : sources[source]}
            playing={playing}
            muted={muted}
            loop={loop}
            nativeControls={nativeControls}
            contentFit={contentFit}
            timeUpdateInterval={interval}
            onStatusChange={(next) => {
              setStatusLog((log) => [...log, next].slice(-6))
              setStatus(next)
              setError(undefined)
            }}
            onError={(e) => setError(describe(e))}
            // The native controls, the end and errors change it too; the state follows.
            onPlayingChange={(isPlaying) => {
              setPlayingLog((log) => [...log, isPlaying ? 'true' : 'false'].slice(-6))
              setPlaying(isPlaying)
            }}
            onTimeUpdate={(update) => {
              setTime(update)
              const now = Date.now()
              setTicks((t) => ({ count: t.count + 1, last: now, gap: t.last === 0 ? 0 : now - t.last }))
            }}
            onPlayToEnd={() => setEnds((n) => n + 1)}
          />
        )}

        <Section title="Events" />
        <Line text={`Status: ${status}`} />
        <Line text={`Error: ${error ?? 'none'}`} />
        <Line
          text={`Playing: ${playing ? 'yes' : 'no'} · ${seconds(time.currentTime)} / ${seconds(time.duration)} · buffered ${seconds(time.bufferedPosition)}`}
        />
        <Line text={`Reached the end: ${ends} time${ends === 1 ? '' : 's'}`} />
        <Line text={`Status log: ${statusLog.join(' → ') || '—'}`} />
        <Line text={`Playing log: ${playingLog.join(', ') || '—'}`} />
        <Line text={`Time updates: ${ticks.count} · last gap ${ticks.gap} ms`} />

        <Section title="Props" />
        <Row>
          <Button label={playing ? 'Pause' : 'Play'} onPress={() => setPlaying((p) => !p)} />
          <Button label={`Muted: ${muted ? 'on' : 'off'}`} onPress={() => setMuted((m) => !m)} />
          <Button label={`Loop: ${loop ? 'on' : 'off'}`} onPress={() => setLoop((l) => !l)} />
        </Row>
        <Row>
          <Button label={`Controls: ${nativeControls ? 'on' : 'off'}`} onPress={() => setNativeControls((c) => !c)} />
          <Button
            label={`Fit: ${contentFit}`}
            onPress={() => setContentFit((f) => fits[(fits.indexOf(f) + 1) % fits.length]!)}
          />
          <Button
            label={shown ? 'Unmount' : 'Mount'}
            onPress={() => {
              // Unmounting releases the player; a new view starts over.
              if (shown) {
                setPlaying(false)
                setStatus('idle')
                setTime({ currentTime: 0, duration: 0, bufferedPosition: 0 })
              }
              setShown((s) => !s)
            }}
          />
        </Row>

        <Row>
          <Button
            label={`Interval: ${interval} s`}
            onPress={() => setInterval_((i) => (i === 0.5 ? 2 : i === 2 ? 0 : 0.5))}
          />
          <Button label="Reset logs" onPress={() => {
            setStatusLog([])
            setPlayingLog([])
            setTicks({ count: 0, last: 0, gap: 0 })
          }} />
        </Row>

        <Section title="seekTo" />
        <Row>
          <Button label="−5 s" disabled={!shown || seeking} onPress={() => seekTo(time.currentTime - 5)} />
          <Button label="+5 s" disabled={!shown || seeking} onPress={() => seekTo(time.currentTime + 5)} />
          <Button label="Near end" disabled={!shown || seeking} onPress={() => seekTo(Math.max(time.duration - 2, 0))} />
          <Button label="Twice" disabled={!shown || seeking} onPress={seekTwice} />
        </Row>
        <Row>
          <Button label="To 3 s" disabled={!shown || seeking} onPress={() => seekTo(3)} />
          <Button label="HLS + seek" disabled={!shown || seeking} onPress={() => switchAndSeek('hls')} />
          <Button label="MP4 + seek" disabled={!shown || seeking} onPress={() => switchAndSeek('mp4')} />
        </Row>
        <Line text={seeking ? 'Seeking…' : seekResult} />
        <Text fontSize={13} color={0x8e8e93ff}>
          Seek on the broken source, or before it loads, to see NOT_LOADED.
        </Text>
      </ScrollViewContent>
    </ScrollView>
  )
}
