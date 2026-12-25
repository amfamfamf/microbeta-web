// DEV only (dev-shots.html): the real pages with a fake signed-in user and invented demo data, for the landing screenshots.
/* eslint-disable react-refresh/only-export-components */
import { StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { UploadsProvider } from '../components/UploadsProvider'
import { Account } from '../pages/Account'
import { Plan } from '../pages/Plan'
import { Recovery } from '../pages/Recovery'
import { ResultView } from '../components/ResultView'
import { fetchClip, posterOf } from '../lib/demoClips'
import type { FeaturesJson, ResultJson } from '../lib/types'
import { AuthContext } from '../lib/auth'
import { setDevFakeActive } from '../lib/devFake'
import { rankStore } from '../lib/rankUp'
import { setDevSupabase } from '../lib/supabase'
import { createFakeSupabase, FAKE_TOKEN, FAKE_UID, installFakeApi } from './fakeBackend'
import { ESTIMATE, shotsTables, STRENGTH } from './shotsData'
import '../styles.css'
import type { Session } from '@supabase/supabase-js'

const AUTH = {
  ready: true,
  session: { access_token: FAKE_TOKEN, user: { id: FAKE_UID, email: 'demo@example.invalid' } } as unknown as Session,
  signIn: async () => {},
  signOut: async () => {},
  signedOut: false,
  clearSignedOut: () => {},
}

function RankUpScreen({ queue = false }: { queue?: boolean }) {
  useEffect(() => {
    const first = { area: 'power_endurance', from: 'V5', to: 'V6', percentile: 52, fromFill: 0.92, toFill: 0.1 }
    rankStore.push(queue ? [first, { area: 'max', from: 'V4', to: 'V5', fromFill: 0.9, toFill: 0.2 }, { area: 'overall', from: 'V5', to: 'V6' }] : [first])
    return () => rankStore.clear()
  }, [queue])
  return null
}

/** The result / video analysis screen on the public demo clip (tip card, skeleton overlay): the landing screenshot of the player. */
function VideoShot() {
  const [clip, setClip] = useState<{ result: ResultJson; features: FeaturesJson; videoUrl: string } | null>(null)
  useEffect(() => {
    void fetchClip('blue-v6-vertcity_1').then(setClip)
  }, [])
  if (!clip) return null
  return (
    <div className="home-clip" style={{ height: '100dvh', borderRadius: 0 }}>
      <ResultView result={clip.result} features={clip.features} videoUrl={clip.videoUrl} poster={posterOf('blue-v6-vertcity_1')} preload="auto" compact fill topBar={false} />
    </div>
  )
}

function Shell() {
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const tables = shotsTables()
    const sb = createFakeSupabase(tables) as unknown as Record<string, unknown>
    sb.channel = () => ({ on() { return this }, subscribe() { return this } })
    sb.removeChannel = () => {}
    setDevSupabase(sb as never)
    const restore = installFakeApi(tables, { strength: STRENGTH, estimate: ESTIMATE })
    setDevFakeActive(true)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the pages mount only after the fakes are installed
    setReady(true)
    return () => {
      restore()
      setDevSupabase(null)
      setDevFakeActive(false)
    }
  }, [])
  if (!ready) return null
  return (
    <AuthContext.Provider value={AUTH}>
      <UploadsProvider>
        <HashRouter>
          <Layout>
            <Routes>
              <Route path="/plan" element={<Plan />} />
              <Route path="/recovery" element={<Recovery />} />
              <Route path="/account/:section?" element={<Account />} />
              <Route path="/video" element={<VideoShot />} />
              <Route path="/rankup" element={<RankUpScreen />} />
              <Route path="/rankup-queue" element={<RankUpScreen queue />} />
            </Routes>
          </Layout>
        </HashRouter>
      </UploadsProvider>
    </AuthContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
)
