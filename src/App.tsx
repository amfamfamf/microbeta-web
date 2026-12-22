import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Plan } from './pages/Plan'
import { Account } from './pages/Account'
import { Recovery } from './pages/Recovery'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Layout, RequireAuth } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { Jobs } from './pages/Jobs'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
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
            <Route path="/s/:token" element={<SharePage />} />
            <Route path="/groups/new" element={<RequireAuth><RequireFlow><GroupUpload /></RequireFlow></RequireAuth>} />
            <Route path="/start" element={<RequireAuth><Start /></RequireAuth>} />
            <Route path="/groups/:id" element={<GroupRedirect />} />
            {/* One element for both (2026-12-01): the Video analysis feed moves between them without remounting. */}
            <Route path="/climbs/:id" element={<RequireAuth><RequireFlow><ClimbsRoute /></RequireFlow></RequireAuth>} />
            <Route path="/jobs" element={<RequireAuth><RequireFlow><Jobs /></RequireFlow></RequireAuth>} />
            <Route path="/account/:section?" element={<RequireAuth><Account /></RequireAuth>} />
            <Route path="/recovery" element={<RequireAuth><RequireFlow><Recovery /></RequireFlow></RequireAuth>} />
            <Route path="/plan" element={<RequireAuth><RequireFlow><Plan /></RequireFlow></RequireAuth>} />
            <Route path="/jobs/:id" element={<RequireAuth><RequireFlow><ClimbsRoute /></RequireFlow></RequireAuth>} />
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
