import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { PantryProvider } from './data/PantryContext'
import { Layout } from './components/Layout'
import { AdvancedProvider } from './data/AdvancedContext'

const Dashboard = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })))
const Inventory = lazy(() => import('./pages/Inventory').then((module) => ({ default: module.Inventory })))
const Donors = lazy(() => import('./pages/Donors').then((module) => ({ default: module.Donors })))
const Households = lazy(() => import('./pages/Households').then((module) => ({ default: module.Households })))
const Distributions = lazy(() => import('./pages/Distributions').then((module) => ({ default: module.Distributions })))
const Appointments = lazy(() => import('./pages/Appointments').then((module) => ({ default: module.Appointments })))
const Volunteers = lazy(() => import('./pages/Volunteers').then((module) => ({ default: module.Volunteers })))
const ShiftSchedulingWorkspace = lazy(() => import('./pages/ShiftSchedulingWorkspace').then((module) => ({ default: module.ShiftSchedulingWorkspace })))
const Reports = lazy(() => import('./pages/Reports').then((module) => ({ default: module.Reports })))
const SettingsPage = lazy(() => import('./pages/Settings').then((module) => ({ default: module.SettingsPage })))
const NotFound = lazy(() => import('./pages/NotFound').then((module) => ({ default: module.NotFound })))
const OperationsCenter = lazy(() => import('./pages/OperationsCenter').then((module) => ({ default: module.OperationsCenter })))
const WarehouseOperations = lazy(() => import('./pages/WarehouseOperations').then((module) => ({ default: module.WarehouseOperations })))
const SupplyWorkspace = lazy(() => import('./pages/SupplyWorkspace').then((module) => ({ default: module.SupplyWorkspace })))
const ClientDistributionWorkspace = lazy(() => import('./pages/ClientDistributionWorkspace').then((module) => ({ default: module.ClientDistributionWorkspace })))
const MobilePartnerWorkspace = lazy(() => import('./pages/MobilePartnerWorkspace').then((module) => ({ default: module.MobilePartnerWorkspace })))
const WorkforceComplianceWorkspace = lazy(() => import('./pages/WorkforceComplianceWorkspace').then((module) => ({ default: module.WorkforceComplianceWorkspace })))
const DataGovernanceWorkspace = lazy(() => import('./pages/DataGovernanceWorkspace').then((module) => ({ default: module.DataGovernanceWorkspace })))
const ContinuityNutritionWorkspace = lazy(() => import('./pages/ContinuityNutritionWorkspace').then((module) => ({ default: module.ContinuityNutritionWorkspace })))
const ServicePlanningWorkspace = lazy(() => import('./pages/ServicePlanningWorkspace').then((module) => ({ default: module.ServicePlanningWorkspace })))
const ProcurementStewardshipWorkspace = lazy(() => import('./pages/ProcurementStewardshipWorkspace').then((module) => ({ default: module.ProcurementStewardshipWorkspace })))
const NetworkImpactWorkspace = lazy(() => import('./pages/NetworkImpactWorkspace').then((module) => ({ default: module.NetworkImpactWorkspace })))
const AssuranceWorkspace = lazy(() => import('./pages/AssuranceWorkspace').then((module) => ({ default: module.AssuranceWorkspace })))
const CaseResolutionWorkspace = lazy(() => import('./pages/CaseResolutionWorkspace').then((module) => ({ default: module.CaseResolutionWorkspace })))
const AccessAnalyticsWorkspace = lazy(() => import('./pages/AccessAnalyticsWorkspace').then((module) => ({ default: module.AccessAnalyticsWorkspace })))

export default function App() {
  return (
    <PantryProvider>
      <AdvancedProvider><BrowserRouter>
        <Routes>
          <Route element={<Suspense fallback={<div className="loading" role="status"><span /> Loading workspace…</div>}><Layout /></Suspense>}>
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
            <Route path="shift-scheduling" element={<ShiftSchedulingWorkspace />} />
            <Route path="workforce-compliance" element={<WorkforceComplianceWorkspace />} />
            <Route path="reports" element={<Reports />} />
            <Route path="operations" element={<OperationsCenter />} />
            <Route path="data-governance" element={<DataGovernanceWorkspace />} />
            <Route path="continuity" element={<ContinuityNutritionWorkspace />} />
            <Route path="service-planning" element={<ServicePlanningWorkspace />} />
            <Route path="procurement-stewardship" element={<ProcurementStewardshipWorkspace />} />
            <Route path="network-impact" element={<NetworkImpactWorkspace />} />
            <Route path="assurance" element={<AssuranceWorkspace />} />
            <Route path="case-resolution" element={<CaseResolutionWorkspace />} />
            <Route path="access-analytics" element={<AccessAnalyticsWorkspace />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter></AdvancedProvider>
    </PantryProvider>
  )
}
