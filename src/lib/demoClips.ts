/** Where the public demo clips live (public/demo/clips/<id>/): the landing hero uses one of them. */
export const CLIPS_BASE = `${import.meta.env.BASE_URL}demo/clips/`

export function clipBase(id: string): string {
  return `${CLIPS_BASE}${encodeURIComponent(id)}/`
}
