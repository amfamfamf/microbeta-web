import type { CSSProperties, ReactNode } from 'react'

/**
 * Loading skeletons: the FINAL layout in grey blocks (same paddings and heights as the real cards), with a low-contrast shimmer,
 * so the content replaces them in place with no layout shift. The blocks are aria-hidden; one polite live region says "Loading".
 * Reduced motion: a static fill (CSS).
 */
export function SkeletonPage({ label = 'Loading', className = '', children }: { label?: string; className?: string; children: ReactNode }) {
  return (
    <div className={'stack skeleton-page ' + className} aria-busy="true">
      <p className="sr-only" role="status" aria-live="polite">
        {label}
      </p>
      <div className="stack" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

/** One grey block. */
export const Sk = ({ w, h, r, className = '', style }: { w?: number | string; h?: number | string; r?: number | string; className?: string; style?: CSSProperties }) => (
  <span className={'skeleton ' + className} style={{ width: w, height: h, borderRadius: r, ...style }} />
)

const AREAS = [0, 1, 2, 3]

/** Profile index: the hero + four area bars + the About you row. */
function ProfileIndexSk() {
  return (
    <>
      <section className="card area-bars">
        <div className="profile-hero">
          <Sk className="grade-skel" style={{ height: 46 }} />
          <span className="skeleton-lines">
            <Sk className="line" />
            <Sk className="line short" />
          </span>
        </div>
        <ul className="area-bar-list">
          {AREAS.map((i) => (
            <li key={i}>
              <div className="area-bar-row">
                <span className="area-bar-top">
                  <Sk w={110} h={20} />
                  <Sk w={32} h={20} style={{ marginLeft: 'auto' }} />
                </span>
                <span className="area-bar-track">
                  <Sk w="100%" h="100%" r={999} />
                </span>
              </div>
            </li>
          ))}
        </ul>
        <Sk h={40} w="100%" />
        <Sk h={44} r={22} style={{ marginTop: 8 }} />
      </section>
      <nav className="card profile-index">
        <div className="profile-row">
          <span className="profile-row-text">
            <Sk w={90} h={20} />
            <Sk w="70%" h={24} />
          </span>
        </div>
      </nav>
    </>
  )
}

/** A strength card: header with a ring, then rows (title, input, bar, caption). */
function StrengthCardSk({ rows, head = true }: { rows: number; head?: boolean }) {
  return (
    <section className="card profile-section">
      {head && (
        <div className="strength-head">
          <Sk w={140} h={22} />
          <Sk w={44} h={44} r="50%" />
        </div>
      )}
      <ul className="strength-list area-body">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="strength-row">
            <div className="field-stack">
              <Sk w="60%" h={24} />
              <Sk h={44} r={22} />
              <Sk h={20} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The Profile pages: the index, or a section (About you, Strength data, one area). */
export function ProfileSkeleton({ section }: { section?: string }) {
  return (
    <SkeletonPage label="Loading your climbing profile" className="profile-page">
      {!section ? (
        <ProfileIndexSk />
      ) : section === 'about' ? (
        <section className="card profile-section about">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="field-stack">
              <Sk w="45%" h={22} />
              <Sk h={44} r={22} />
            </div>
          ))}
        </section>
      ) : section === 'strength' ? (
        <>
          <StrengthCardSk rows={2} />
          <StrengthCardSk rows={1} />
          <StrengthCardSk rows={2} />
        </>
      ) : (
        <StrengthCardSk rows={2} head={false} />
      )}
    </SkeletonPage>
  )
}

const BAR_H = [38, 70, 52, 84, 96, 62, 104, 58, 30]

/** The Plan page: the block chart card and the day rows. */
export function PlanSkeleton() {
  return (
    <SkeletonPage label="Loading your plan" className="plan-page">
      <section className="card block-card">
        <Sk w="55%" h={24} />
        <div className="block-chart" style={{ gridTemplateColumns: 'repeat(9, minmax(44px, 1fr))' }}>
          {BAR_H.map((h, i) => (
            <span key={i} className="block-bar-slot">
              <Sk w="100%" h={h} r={6} />
            </span>
          ))}
        </div>
        <Sk w="100%" h={16} />
        <Sk w="80%" h={18} />
      </section>
      <Sk h={44} r={12} />
      {/* The week: today's card (open) and six one-line rows, the real height (569 px) so the plan lands in place. */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: 569 }}>
        <Sk r={16} style={{ flex: 3.4 }} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Sk key={i} r={16} style={{ flex: 1 }} />
        ))}
      </div>
      <Sk h={90} r={16} />
      <Sk h={60} r={16} />
    </SkeletonPage>
  )
}

/** The Recovery page: pills, the phase block, the exercise list. */
export function RecoverySkeleton() {
  return (
    <SkeletonPage label="Loading your injuries" className="recovery-page">
      <div className="rec-sticky skeleton-sticky" style={{ height: 178 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Sk w={92} h={44} r={22} />
          <Sk w={124} h={44} r={22} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Sk h={44} r={12} style={{ flex: 1 }} />
          <Sk h={44} r={12} style={{ flex: 1 }} />
          <Sk h={44} r={12} style={{ flex: 1 }} />
        </div>
        <Sk h={40} r={20} />
      </div>
      <section className="card rec-card" style={{ minHeight: 570 }}>
        <Sk w="60%" h={24} />
        {[0, 1, 2].map((i) => (
          <div key={i} className="stack" style={{ gap: 6, marginTop: 16 }}>
            <Sk w="45%" h={22} />
            <Sk h={18} />
            <Sk w="80%" h={18} />
          </div>
        ))}
      </section>
      <Sk h={96} r={16} />
      <Sk h={120} r={16} />
    </SkeletonPage>
  )
}

/** The Videos list: a grid of tiles. */
export function VideosSkeleton() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status" aria-live="polite">
        Loading your videos
      </p>
      <ul className="video-grid route-grid" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <li key={i}>
            <Sk w="100%" r={8} style={{ aspectRatio: '3 / 4' }} />
          </li>
        ))}
      </ul>
    </div>
  )
}

export const FadeIn = ({ children }: { children: ReactNode }) => <div className="fade-in">{children}</div>
