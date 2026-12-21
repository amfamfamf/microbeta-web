/**
 * "Clear injuries" without an LLM call. The ONE call that depends on the backend is `deleteAll` (DELETE /injuries, contract
 * v1.72: `{ cleared, plan_id, plan }`). An older backend answers 404/405: then each injury is deleted by id (the server
 * rebuilds the training plan after those too). Pure: the calls are passed in, so it is node-tested against a mock.
 */
export async function clearInjuriesWith(deleteAll: () => Promise<unknown>, deleteOne: (id: string) => Promise<unknown>, ids: string[]): Promise<void> {
  try {
    await deleteAll()
  } catch (e) {
    const status = (e as { status?: number }).status
    if (status !== 404 && status !== 405) throw e
    const results = await Promise.allSettled(ids.map((id) => deleteOne(id)))
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed) throw failed.reason
  }
}
