/// <reference lib="webworker" />
import { compressJob } from './compressCore'

/** One compression per worker: { file } in, { progress } updates, then { result } or { error } out. The page stops it with terminate(). */
self.onmessage = async (e: MessageEvent<{ file: Blob }>) => {
  try {
    const result = await compressJob(e.data.file).run((progress) => self.postMessage({ progress }))
    self.postMessage({ result })
  } catch (err) {
    self.postMessage({ error: String((err as Error)?.message ?? err) })
  }
}
