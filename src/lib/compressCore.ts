/**
 * Phone-side compression with WebCodecs + mediabunny (MP4/MOV demux and MP4 mux). Runs in a worker (compress.worker.ts)
 * and, if the browser cannot start module workers, on the page (WebCodecs work is async, so the page stays responsive).
 */
import {
  BlobSource,
  BufferTarget,
  canEncodeVideo,
  Conversion,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  QTFF,
  Quality,
  type ConversionVideoOptions,
  type Rotation,
} from 'mediabunny'
import { GpuFrames, isHdrTransfer } from './hdrFrames'
import { AUDIO_BITRATE, bitrateFor, noEncoder, planCompress, SERVER_MAX_BYTES, TARGET_BITRATE, TARGET_FPS, type CompressPlan } from './compressPlan'

/** A source AAC track up to this bitrate is copied; louder ones are re-encoded at `AUDIO_BITRATE` to fit the budget. */
const COPY_AUDIO_MAX_BPS = 160_000

export type CompressResult =
  /** Upload this file (the original when `blob` is null). */
  | { ok: true; blob: Blob | null; plan: CompressPlan['do']; ms: number; width?: number; height?: number; hdr?: boolean; bitrate?: number }
  | { ok: false; msg: string }

export interface CompressJob {
  run: (onProgress?: (p: number) => void) => Promise<CompressResult>
  cancel: () => void
}

export function compressJob(file: Blob): CompressJob {
  let conversion: Conversion | null = null
  let canceled = false
  return {
    cancel: () => {
      canceled = true
      void conversion?.cancel().catch(() => {})
    },
    run: async (onProgress) => {
      const t0 = performance.now()
      const ms = () => Math.round(performance.now() - t0)
      let frames: GpuFrames | null = null
      const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] })
      try {
        let plan: CompressPlan
        let hdr = false
        let colorSpace: VideoColorSpaceInit = {}
        let rotation = 0
        let track
        try {
          track = await input.getPrimaryVideoTrack()
        } catch {
          track = null
        }
        if (!track) {
          // Unreadable here (the server checks again): the original if storage takes it.
          plan = noEncoder(file.size)
        } else {
          colorSpace = await track.getColorSpace().catch(() => ({}) as VideoColorSpaceInit)
          hdr = isHdrTransfer(colorSpace.transfer)
          rotation = track.rotation
          const width = await track.getDisplayWidth()
          const height = await track.getDisplayHeight()
          const target = planCompress({ size: file.size, width, height, canEncode: true })
          let canEncode = false
          if (target.do === 'encode' && typeof VideoEncoder !== 'undefined') {
            canEncode =
              (await track.canDecode().catch(() => false)) &&
              (await canEncodeVideo('avc', { width: target.width, height: target.height, bitrate: TARGET_BITRATE }).catch(() => false))
          }
          plan = planCompress({ size: file.size, width, height, canEncode })
        }
        if (plan.do === 'fail') return { ok: false, msg: plan.msg }
        if (plan.do === 'keep' || canceled) return { ok: true, blob: null, plan: plan.do, ms: ms() }

        // v1.27: clips up to 3 minutes must still fit 50 MB, so the bitrate follows the length (3.5 Mbps up to about
        // 101 s, about 1.97 Mbps at 180 s). If the encoder still overshoots the server limit, one more try at 75 %.
        const durationS = await input.computeDuration().catch(() => null)
        let bitrate = bitrateFor(durationS)
        // Every source: resize (Lanczos-3) and rotate on the GPU and pack I420 with the source's own matrix and color
        // tags (GpuFrames). mediabunny's canvas path would resize with one bilinear sample, tone-map HDR (crushed
        // shadows) and re-encode as BT.709 / sRGB. `rotate` cancels the track rotation so mediabunny passes the decoded
        // frames through untouched.
        try {
          frames = new GpuFrames(plan.width, plan.height, rotation, colorSpace)
        } catch {
          frames = null // no WebGL2 / float target: the canvas path, still a valid upload
        }
        let copyAudio = false
        try {
          const at = await input.getPrimaryAudioTrack()
          const bps = at ? await at.getAverageBitrate() : null
          copyAudio = !!at && at.codec === 'aac' && (bps === null || bps <= COPY_AUDIO_MAX_BPS)
        } catch {
          copyAudio = false
        }
        for (let attempt = 0; ; attempt++) {
          const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
          const encode = { frameRate: TARGET_FPS, codec: 'avc', quality: new Quality({ bitrate }), forceTranscode: true } as const
          const fr = frames
          const video: ConversionVideoOptions = fr
            ? {
                ...encode,
                rotate: ((360 - rotation) % 360) as Rotation,
                process: (sample) => {
                  const f = sample.toVideoFrame()
                  try {
                    return fr.draw(f, sample.timestamp, sample.duration)
                  } finally {
                    f.close()
                  }
                },
                processedWidth: plan.width,
                processedHeight: plan.height,
              }
            : { ...encode, width: plan.width, height: plan.height, fit: 'contain' }
          // Audio is kept. AAC sources (every phone camera) are copied as they are (2026-12-08): iOS Safari has no AAC
          // encoder, so a re-encode dropped the track and the sound button never showed. Other codecs, or an AAC
          // track above `COPY_AUDIO_MAX_BPS`, are re-encoded to AAC; a browser that cannot do that drops audio only.
          const audio = copyAudio ? {} : ({ codec: 'aac', quality: new Quality(AUDIO_BITRATE), forceTranscode: true } as const)
          conversion = await Conversion.init({ input, output, tracks: 'primary', video, audio, showWarnings: false })
          if (!conversion.isValid) return fallback(file.size, ms())
          if (onProgress) conversion.onProgress = (p) => onProgress(p)
          try {
            await conversion.execute()
          } catch (e) {
            if (canceled) throw e
            return fallback(file.size, ms())
          }
          const buf = (output.target as BufferTarget).buffer
          if (!buf) return fallback(file.size, ms())
          if (buf.byteLength > SERVER_MAX_BYTES) {
            if (attempt === 0 && !canceled) {
              bitrate = Math.floor(bitrate * 0.75)
              continue
            }
            return { ok: false, msg: 'This video is still over 50 MB after shrinking it. Trim it to the climb.' }
          }
          // Rare: the source was already smaller (a tight 720p file just over 45 MB).
          if (buf.byteLength >= file.size) return { ok: true, blob: null, plan: 'keep', ms: ms() }
          return {
            ok: true,
            blob: new Blob([buf], { type: 'video/mp4' }),
            plan: 'encode',
            ms: ms(),
            width: plan.width,
            height: plan.height,
            hdr: hdr && !!frames,
            bitrate,
          }
        }
      } finally {
        frames?.dispose()
        input.dispose?.()
      }
    },
  }
}

/** The encode failed part way (e.g. a decoder error): treat it as no encoder. */
function fallback(size: number, ms: number): CompressResult {
  const p = noEncoder(size)
  return p.do === 'fail' ? { ok: false, msg: p.msg } : { ok: true, blob: null, plan: 'keep', ms }
}
