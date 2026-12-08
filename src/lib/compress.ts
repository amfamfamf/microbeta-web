import type { CompressResult } from './compressCore'

/**
 * Shrink one video before upload (v1.26.1: storage takes at most 50 MB). Resolves with the file to upload (a new MP4,
 * or the original when it is small enough or the browser cannot encode), or { ok: false, msg } when the video cannot
 * be uploaded at all. Runs in a worker; `abort` stops it (the promise then rejects).
 */
export function compressVideo(file: File, onProgress?: (p: number) => void): { promise: Promise<CompressResult>; abort: () => void } {
  let worker: Worker | null = null
  let stop: () => void = () => {}
  const promise = new Promise<CompressResult>((resolve, reject) => {
    let done = false
    stop = () => {
      if (done) return
      done = true
      worker?.terminate()
      reject(new Error('aborted'))
    }
    try {
      worker = new Worker(new URL('./compress.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      worker = null
    }
    if (!worker) {
      // No module workers: run on the page (WebCodecs is async, the page stays responsive).
      void import('./compressCore').then(({ compressJob }) => {
        const job = compressJob(file)
        stop = () => {
          if (done) return
          done = true
          job.cancel()
          reject(new Error('aborted'))
        }
        job.run(onProgress).then(
          (r) => !done && ((done = true), resolve(r)),
          (e) => !done && ((done = true), reject(e)),
        )
      }, reject)
      return
    }
    const w = worker
    w.onmessage = (e: MessageEvent<{ result?: CompressResult; error?: string; progress?: number }>) => {
      if (done) return
      if (typeof e.data.progress === 'number') {
        onProgress?.(e.data.progress)
        return
      }
      done = true
      w.terminate()
      if (e.data.result) resolve(e.data.result)
      else reject(new Error(e.data.error || 'compress failed'))
    }
    w.onerror = (e) => {
      if (done) return
      done = true
      w.terminate()
      reject(new Error(e.message || 'compress worker failed'))
    }
    w.postMessage({ file })
  })
  return { promise, abort: () => stop() }
}
