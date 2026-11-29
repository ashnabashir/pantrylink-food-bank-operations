import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { PantryProvider } from './data/PantryContext'
import { Layout } from './components/Layout'
import { Dashboard } from './pages/Dashboard'
import { Inventory } from './pages/Inventory'
import { Donors } from './pages/Donors'
import { Households } from './pages/Households'
import { Distributions } from './pages/Distributions'
import { Appointments } from './pages/Appointments'
import { Volunteers } from './pages/Volunteers'
import { Reports } from './pages/Reports'
import { SettingsPage } from './pages/Settings'
import { NotFound } from './pages/NotFound'
import { OperationsCenter } from './pages/OperationsCenter'
import { AdvancedProvider } from './data/AdvancedContext'
import { WarehouseOperations } from './pages/WarehouseOperations'
import { SupplyWorkspace } from './pages/SupplyWorkspace'
import { ClientDistributionWorkspace } from './pages/ClientDistributionWorkspace'
import { MobilePartnerWorkspace } from './pages/MobilePartnerWorkspace'
import { WorkforceComplianceWorkspace } from './pages/WorkforceComplianceWorkspace'
import { DataGovernanceWorkspace } from './pages/DataGovernanceWorkspace'

export default function App() {
  return (
    <PantryProvider>
      <AdvancedProvider><BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="warehouse" element={<WarehouseOperations />} />
            <Route path="donors" element={<Donors />} />
            <Route path="supply" element={<SupplyWorkspace />} />
            <Route path="households" element={<Households />} />
            <Route path="client-services" element={<ClientDistributionWorkspace />} />
            <Route path="field-operations" element={<MobilePartnerWorkspace />} />
            <Route path="distributions" element={<Distributions />} />
            <Route path="appointments" element={<Appointments />} />
            <Route path="volunteers" element={<Volunteers />} />
            <Route path="workforce-compliance" element={<WorkforceComplianceWorkspace />} />
            <Route path="reports" element={<Reports />} />
            <Route path="operations" element={<OperationsCenter />} />
            <Route path="data-governance" element={<DataGovernanceWorkspace />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter></AdvancedProvider>
    </PantryProvider>
  )
}
