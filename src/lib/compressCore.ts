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
} from 'mediabunny'
import { noEncoder, planCompress, TARGET_BITRATE, TARGET_FPS, type CompressPlan } from './compressPlan'

export type CompressResult =
  /** Upload this file (the original when `blob` is null). */
  | { ok: true; blob: Blob | null; plan: CompressPlan['do']; ms: number; width?: number; height?: number }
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
      const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] })
      try {
        let plan: CompressPlan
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

        const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
        conversion = await Conversion.init({
          input,
          output,
          tracks: 'primary',
          video: {
            width: plan.width,
            height: plan.height,
            fit: 'contain',
            frameRate: TARGET_FPS,
            codec: 'avc',
            quality: new Quality({ bitrate: TARGET_BITRATE }),
            forceTranscode: true,
          },
          audio: { discard: true },
        })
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
        // Rare: the source was already smaller (a tight 720p file just over 45 MB).
        if (buf.byteLength >= file.size) return { ok: true, blob: null, plan: 'keep', ms: ms() }
        return { ok: true, blob: new Blob([buf], { type: 'video/mp4' }), plan: 'encode', ms: ms(), width: plan.width, height: plan.height }
      } finally {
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
