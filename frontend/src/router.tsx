import type { ReactNode } from "react";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
import {
  BarChart3,
  LayoutDashboard,
  ListOrdered,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import { useAuth } from "@/store/auth";
import { LoginPage } from "@/pages/LoginPage";
import { HomePage } from "@/pages/HomePage";
import { PosPage } from "@/pages/emprendedor/PosPage";
import { InventoryPage } from "@/pages/emprendedor/InventoryPage";
import { EntrepreneurReportPage } from "@/pages/emprendedor/EntrepreneurReportPage";
import { OrganizerOverviewPage } from "@/pages/organizador/OrganizerOverviewPage";
import { OrganizerReportPage } from "@/pages/organizador/OrganizerReportPage";
import { OrganizerAccountsPage } from "@/pages/organizador/OrganizerAccountsPage";
import { FairStandsPage } from "@/pages/comprador/FairStandsPage";
import { StandCatalogPage } from "@/pages/comprador/StandCatalogPage";
import { SalesListPage } from "@/pages/SalesListPage";
import { DeliveriesPage } from "@/pages/DeliveriesPage";
import { ReceiptPage } from "@/pages/ReceiptPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

function RequireRole({
  role,
  children,
}: {
  role: "emprendedor" | "organizador";
  children: ReactNode;
}) {
  const user = useAuth((state) => state.user);
  const token = useAuth((state) => state.token);
  const location = useLocation();

  if (!user || !token)
    return <Navigate to='/login' replace state={{ from: location.pathname }} />;
  if (user.role !== role) {
    return (
      <Navigate to={user.role === "organizador" ? "/o" : "/e/pos"} replace />
    );
  }
  return <>{children}</>;
}

const entrepreneurNav: NavItem[] = [
  { to: "/e/pos", label: "Vender", icon: ShoppingCart },
  { to: "/e/inventario", label: "Inventario", icon: Package },
  { to: "/e/ventas", label: "Ventas", icon: ListOrdered },
  { to: "/e/deliveries", label: "Delivery", icon: Truck },
  { to: "/e/reporte", label: "Reportes", icon: Receipt },
];

const organizerNav: NavItem[] = [
  { to: "/o", label: "Panel", icon: LayoutDashboard, end: true },
  { to: "/o/ventas", label: "Ventas", icon: ListOrdered },
  { to: "/o/deliveries", label: "Delivery", icon: Truck },
  { to: "/o/reportes", label: "Reporte general", icon: BarChart3 },
  { to: "/o/cuentas", label: "Cuentas", icon: Users },
];

function EmprendedorLayout() {
  return (
    <RequireRole role='emprendedor'>
      <AppShell nav={entrepreneurNav}>
        <Outlet />
      </AppShell>
    </RequireRole>
  );
}

function OrganizerLayout() {
  return (
    <RequireRole role='organizador'>
      <AppShell nav={organizerNav}>
        <Outlet />
      </AppShell>
    </RequireRole>
  );
}

function RootRedirect() {
  const user = useAuth((state) => state.user);
  const token = useAuth((state) => state.token);
  if (!user || !token) return <HomePage />;
  return (
    <Navigate to={user.role === "organizador" ? "/o" : "/e/pos"} replace />
  );
}

export const router = createBrowserRouter([
  { path: "/", element: <RootRedirect /> },
  { path: "/login", element: <LoginPage /> },
  {
    element: <EmprendedorLayout />,
    children: [
      { path: "/e", element: <Navigate to='/e/pos' replace /> },
      { path: "/e/pos", element: <PosPage /> },
      { path: "/e/inventario", element: <InventoryPage /> },
      { path: "/e/ventas", element: <SalesListPage /> },
      { path: "/e/deliveries", element: <DeliveriesPage /> },
      { path: "/e/reporte", element: <EntrepreneurReportPage /> },
    ],
  },
  {
    element: <OrganizerLayout />,
    children: [
      { path: "/o", element: <OrganizerOverviewPage /> },
      { path: "/o/ventas", element: <SalesListPage /> },
      { path: "/o/deliveries", element: <DeliveriesPage /> },
      { path: "/o/reportes", element: <OrganizerReportPage /> },
      { path: "/o/cuentas", element: <OrganizerAccountsPage /> },
    ],
  },
  { path: "/feria", element: <FairStandsPage /> },
  { path: "/stand/:qrCode", element: <StandCatalogPage /> },
  { path: "/recibo/:token", element: <ReceiptPage /> },
  { path: "*", element: <NotFoundPage /> },
]);
