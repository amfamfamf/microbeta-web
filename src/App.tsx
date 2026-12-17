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

export default function App() {
  return (
    <AuthProvider>
      <UploadsProvider>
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
            <Route path="/groups/new" element={<RequireInvite><GroupUpload /></RequireInvite>} />
            <Route path="/groups/:id" element={<GroupRedirect />} />
            {/* One element for both (2026-12-01): the My climbs feed moves between them without remounting. */}
            <Route path="/climbs/:id" element={<RequireInvite><ClimbsRoute /></RequireInvite>} />
            <Route path="/jobs" element={<RequireInvite><Jobs /></RequireInvite>} />
            {/* Account replaces Profile (2026-12-01); the climbing profile moved into the Training plan page. */}
            <Route path="/profile" element={<Navigate to="/account" replace />} />
            <Route path="/account/:section?" element={<RequireInvite><Account /></RequireInvite>} />
            <Route path="/recovery" element={<RequireInvite><Recovery /></RequireInvite>} />
            <Route path="/plan" element={<RequireInvite><Plan /></RequireInvite>} />
            <Route path="/jobs/:id" element={<RequireInvite><ClimbsRoute /></RequireInvite>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </ErrorBoundary>
        </Layout>
      </HashRouter>
      </UploadsProvider>
    </AuthProvider>
  )
}
