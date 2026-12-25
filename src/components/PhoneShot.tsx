/** A generic phone frame (rounded body, thin bezel, dynamic-island pill; no brand marks) around a 390 x 844 screenshot at 3x (1170 x 2532, sharp text). */
export function PhoneShot({ src, alt, eager = false, height = 2532, focus = 'top' }: { src: string; alt: string; eager?: boolean; height?: number; focus?: 'top' | 'center' }) {
  return (
    <div className="phone">
      <span className="phone-island" aria-hidden="true" />
      <img className="phone-img" src={src} alt={alt} width={1170} height={height} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} data-focus={focus} />
    </div>
  )
}
