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
import { ScrollView, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'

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
  const [source, setSource] = useState<SourceId>('mp4')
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

  // A new source starts from the beginning, paused.
  const chooseSource = (id: SourceId) => {
    setSource(id)
    setPlaying(false)
    setError(undefined)
    setTime({ currentTime: 0, duration: 0, bufferedPosition: 0 })
    setEnds(0)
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
      <View layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 8 }}>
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

        {shown && (
          <VideoView
            ref={video}
            // A definite width: NitroUI's layout doesn't derive a height from
            // aspectRatio and a stretched width alone.
            layout={{ width: '100%', aspectRatio: 16 / 9 }}
            style={{ cornerRadius: 12 }}
            source={sources[source]}
            playing={playing}
            muted={muted}
            loop={loop}
            nativeControls={nativeControls}
            contentFit={contentFit}
            timeUpdateInterval={0.5}
            onStatusChange={(next) => {
              setStatus(next)
              setError(undefined)
            }}
            onError={(e) => setError(describe(e))}
            // The native controls, the end and errors change it too; the state follows.
            onPlayingChange={setPlaying}
            onTimeUpdate={setTime}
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

        <Section title="seekTo" />
        <Row>
          <Button label="−5 s" disabled={!shown || seeking} onPress={() => seekTo(time.currentTime - 5)} />
          <Button label="+5 s" disabled={!shown || seeking} onPress={() => seekTo(time.currentTime + 5)} />
          <Button label="Near end" disabled={!shown || seeking} onPress={() => seekTo(Math.max(time.duration - 2, 0))} />
          <Button label="Twice" disabled={!shown || seeking} onPress={seekTwice} />
        </Row>
        <Line text={seeking ? 'Seeking…' : seekResult} />
        <Text fontSize={13} color={0x8e8e93ff}>
          Seek on the broken source, or before it loads, to see NOT_LOADED.
        </Text>
      </View>
    </ScrollView>
  )
}
