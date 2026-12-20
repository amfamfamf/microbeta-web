import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Plan } from './pages/Plan'
import { Account } from './pages/Account'
import { Recovery } from './pages/Recovery'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Layout, RequireInvite } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { Demo } from './pages/Demo'
import { DemoClipPage } from './pages/DemoClip'
import { DemoTap } from './pages/DemoTap'
import { Jobs } from './pages/Jobs'
import { Landing } from './pages/Landing'
import { Login, Waitlisted } from './pages/Login'
import { NotFound } from './pages/NotFound'
import { SharePage } from './pages/SharePage'
import { ClimbsRoute, GroupRedirect } from './pages/ClimbPlayer'
import { GroupUpload } from './pages/GroupUpload'
import { UploadsProvider } from './components/UploadsProvider'
import { OnboardingFlowProvider } from './components/OnboardingFlowProvider'
import { RequireFlow } from './components/RequireFlow'
import { Start } from './pages/Start'

// DEV only (localhost): fake-session onboarding test. Dead code in production builds.
const DevStart = import.meta.env.DEV ? lazy(() => import('./dev/DevStart')) : null
const DevDone = import.meta.env.DEV ? lazy(() => import('./dev/DevStart').then((m) => ({ default: m.DevDone }))) : null
const devOn = import.meta.env.DEV && DevStart !== null && DevDone !== null && location.hostname === 'localhost'

export default function App() {
  return (
    <AuthProvider>
      <UploadsProvider>
      <OnboardingFlowProvider>
      <HashRouter>
        <Layout>
          <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/waitlisted" element={<Waitlisted />} />
            <Route path="/demo" element={<Demo />} />
            <Route path="/demo/tap" element={<DemoTap />} />
            <Route path="/demo/:clip" element={<DemoClipPage />} />
            <Route path="/s/:token" element={<SharePage />} />
            {/* One flow for every upload (2026-11-30): the single /upload is gone; old links land on the group flow. */}
            <Route path="/guide" element={<Navigate to="/groups/new" replace />} />
            <Route path="/upload" element={<Navigate to="/groups/new" replace />} />
            <Route path="/groups/new" element={<RequireInvite><RequireFlow><GroupUpload /></RequireFlow></RequireInvite>} />
            <Route path="/start" element={<RequireInvite><Start /></RequireInvite>} />
            <Route path="/groups/:id" element={<GroupRedirect />} />
            {/* One element for both (2026-12-01): the Video analysis feed moves between them without remounting. */}
            <Route path="/climbs/:id" element={<RequireInvite><RequireFlow><ClimbsRoute /></RequireFlow></RequireInvite>} />
            <Route path="/jobs" element={<RequireInvite><RequireFlow><Jobs /></RequireFlow></RequireInvite>} />
            {/* Account replaces Profile (2026-12-01); the climbing profile moved into the Training plan page. */}
            <Route path="/profile" element={<Navigate to="/account" replace />} />
            <Route path="/account/:section?" element={<RequireInvite><Account /></RequireInvite>} />
            <Route path="/recovery" element={<RequireInvite><RequireFlow><Recovery /></RequireFlow></RequireInvite>} />
            <Route path="/plan" element={<RequireInvite><RequireFlow><Plan /></RequireFlow></RequireInvite>} />
            <Route path="/jobs/:id" element={<RequireInvite><RequireFlow><ClimbsRoute /></RequireFlow></RequireInvite>} />
            {devOn && DevStart && DevDone && (
              <>
                <Route path="/dev/start" element={<Suspense fallback={null}><DevStart /></Suspense>} />
                <Route path="/dev/start/done" element={<Suspense fallback={null}><DevDone /></Suspense>} />
              </>
            )}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </ErrorBoundary>
        </Layout>
      </HashRouter>
      </OnboardingFlowProvider>
      </UploadsProvider>
    </AuthProvider>
  )
}
