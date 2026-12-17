import { useCallback, useEffect, useState } from 'react'
import {
  ClipboardList,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  ShieldCheck,
  Store,
  UserRound,
  X,
} from 'lucide-react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BrandWordmark } from '../BrandLogo'
import { staffApi } from '../../lib/api/services'
import StaffNotificationPanel from './StaffNotificationPanel'
import {
  clearStaffSession,
  getStaffSession,
  refreshStaffSession,
  type StaffSession,
} from '../../lib/staff-auth'

const navigation = [
  { label: 'Dashboard Operasional', shortLabel: 'Dashboard', to: '/staff/dashboard', icon: LayoutGrid, end: true },
  { label: 'Pesanan', shortLabel: 'Pesanan', to: '/staff/pesanan', icon: ClipboardList },
  { label: 'Produk & Stok', shortLabel: 'Produk', to: '/staff/produk', icon: Package },
  { label: 'Profil Saya', shortLabel: 'Profil', to: '/staff/profil', icon: UserRound },
]

const pageTitles: Record<string, string> = {
  dashboard: 'Dashboard',
  pesanan: 'Pesanan',
  produk: 'Produk & Stok',
  profil: 'Profil Saya',
}

const storeStatusMeta: Record<
  StaffSession['storeStatus'],
  { label: string; dotClassName: string; badgeClassName: string }
> = {
  aktif: {
    label: 'Toko Aktif (Buka)',
    dotClassName: 'bg-emerald-500',
    badgeClassName: 'border-emerald-100 bg-emerald-50/70 text-emerald-700',
  },
  nonaktif: {
    label: 'Toko Nonaktif',
    dotClassName: 'bg-red-500',
    badgeClassName: 'border-red-100 bg-red-50/70 text-red-700',
  },
  pending: {
    label: 'Menunggu Verifikasi',
    dotClassName: 'bg-amber-500',
    badgeClassName: 'border-amber-100 bg-amber-50/70 text-amber-700',
  },
  ditolak: {
    label: 'Toko Ditolak',
    dotClassName: 'bg-red-500',
    badgeClassName: 'border-red-100 bg-red-50/70 text-red-700',
  },
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function SidebarContent({
  session,
  pendingCount,
  onNavigate,
  drawer = false,
}: {
  session: StaffSession
  pendingCount: number
  onNavigate?: () => void
  drawer?: boolean
}) {
  const navigate = useNavigate()
  const statusMeta = storeStatusMeta[session.storeStatus]

  function handleLogout() {
    clearStaffSession()
    navigate('/staff/login', { replace: true })
  }

  return (
    <div className="flex h-full flex-col">
      <div className={`flex h-[88px] shrink-0 items-center gap-3 px-6 ${drawer ? 'pr-14' : ''}`}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <BrandWordmark className="h-8 w-auto shrink-0" />
            <span className="rounded-md border border-line px-1.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-slate-500">
              Portal Staf
            </span>
          </div>
          <p className="mt-1.5 truncate text-xs font-medium text-slate-500">{session.storeName}</p>
        </div>
        {drawer && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Tutup menu"
            className="absolute right-4 top-7 flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="px-4">
        <div
          className={`flex h-10 items-center gap-2 rounded-full border px-4 text-[12.5px] font-semibold ${statusMeta.badgeClassName}`}
        >
          <span className={`size-2 rounded-full ${statusMeta.dotClassName}`} />
          {statusMeta.label}
        </div>
      </div>

      <nav className="mt-6 space-y-1 px-3">
        {navigation.map(({ label, to, icon: Icon, end }) => {
          const badge = to === '/staff/pesanan' ? pendingCount : 0

          return (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex h-12 items-center gap-3 rounded-xl px-3.5 text-[13.5px] font-semibold transition ${
                isActive
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-slate-700 hover:bg-[#FAF7F1] hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-[18px] shrink-0" />
                <span className="truncate">{label}</span>
                {badge > 0 && (
                  <span
                    className={`ml-auto flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
          )
        })}
      </nav>

      <div className="mt-auto space-y-3 px-4 pb-4 pt-6">
        <div className="flex gap-2.5 rounded-xl bg-[#F5F0E4] p-3.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#0B3B34]" />
          <p className="text-[11.5px] leading-relaxed text-slate-600">
            <span className="font-semibold text-ink">Mode Operasional Kasir</span> — Akses
            finansial toko dibatasi.
          </p>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl bg-[#F5F0E4] p-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
            {getInitials(session.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-bold text-ink">{session.name}</p>
            <p className="truncate text-[10.5px] text-slate-500">{session.staffRole}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar dari akun staf"
            title="Keluar"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-red-600"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function StaffLayout() {
  const location = useLocation()
  const [session, setSession] = useState<StaffSession | null>(() => getStaffSession())
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)

  const loadCounts = useCallback(async () => {
    try {
      const dashboard = await staffApi.dashboard()
      setPendingCount(dashboard.summary.needAction)
      setUnreadCount(dashboard.summary.unreadNotifications)
    } catch {
      // biarkan badge memakai nilai terakhir saat jaringan bermasalah
    }
  }, [])

  useEffect(() => {
    let active = true
    refreshStaffSession().then((next) => {
      if (active && next) setSession(next)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!session) return
    void loadCounts()
    const interval = window.setInterval(() => void loadCounts(), 60000)
    const handleRefresh = () => void loadCounts()
    window.addEventListener('ratis:staff-refresh', handleRefresh)
    window.addEventListener('ratis:staff-data-changed', handleRefresh)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('ratis:staff-refresh', handleRefresh)
      window.removeEventListener('ratis:staff-data-changed', handleRefresh)
    }
  }, [session, loadCounts])

  if (!session) {
    return <Navigate to="/staff/login" replace />
  }

  const statusMeta = storeStatusMeta[session.storeStatus]

  const activeSegment = location.pathname.split('/')[2] ?? 'dashboard'
  const isProcessPage = location.pathname.endsWith('/proses')
  const isOrderDetailPage =
    activeSegment === 'pesanan' && location.pathname !== '/staff/pesanan' && !isProcessPage
  const pageTitle =
    isProcessPage || isOrderDetailPage
      ? 'Detail Pesanan'
      : pageTitles[activeSegment] ?? 'Dashboard'
  const showDashboardCrumb = activeSegment !== 'dashboard' && activeSegment !== 'pesanan'
  const showOrderListCrumb = activeSegment === 'pesanan' && location.pathname !== '/staff/pesanan'

  function handleHeaderRefresh() {
    if (refreshing) return
    setRefreshing(true)
    window.dispatchEvent(new Event('ratis:staff-refresh'))
    window.setTimeout(() => setRefreshing(false), 900)
  }

  return (
    <div className="staff-theme min-h-screen bg-[#FAF7F1]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[300px] border-r border-line bg-white lg:block">
        <SidebarContent
          session={session}
          pendingCount={pendingCount}
        />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-[300px] max-w-[85vw] bg-white shadow-2xl">
            <SidebarContent
              session={session}
              pendingCount={pendingCount}
              drawer
              onNavigate={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      <div className="lg:pl-[300px]">
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:h-[88px] lg:px-8">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 lg:hidden"
            >
              <Menu className="size-5" />
            </button>

            <nav className="hidden items-center gap-2.5 text-[13px] lg:flex">
              <Store className="size-5 text-slate-400" />
              <span className="text-slate-500">Operasional Toko</span>
              <span className="text-slate-300">/</span>
              {showDashboardCrumb && (
                <>
                  <Link to="/staff/dashboard" className="text-slate-500 transition hover:text-primary">
                    Dashboard
                  </Link>
                  <span className="text-slate-300">/</span>
                </>
              )}
              {showOrderListCrumb && (
                <>
                  <Link to="/staff/pesanan" className="text-slate-500 transition hover:text-primary">
                    Pesanan
                  </Link>
                  <span className="text-slate-300">/</span>
                </>
              )}
              <span className="font-semibold text-ink">{pageTitle}</span>
            </nav>

            <div className="min-w-0 lg:hidden">
              <p className="truncate text-[13px] font-bold text-ink">{session.storeName}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
                <span className={`size-1.5 rounded-full ${statusMeta.dotClassName}`} />
                {statusMeta.label}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span
                className={`hidden items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold xl:inline-flex ${statusMeta.badgeClassName}`}
              >
                <span className={`size-2 rounded-full ${statusMeta.dotClassName}`} />
                {statusMeta.label}
              </span>

              <button
                type="button"
                onClick={handleHeaderRefresh}
                className="hidden h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[12.5px] font-semibold text-slate-700 transition hover:border-primary/30 hover:text-primary sm:flex"
              >
                <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
                Muat Ulang Data
              </button>

              <StaffNotificationPanel unreadCount={unreadCount} />

              <span aria-hidden className="mx-1 hidden h-7 w-px bg-line sm:block" />

              <span className="relative flex size-10 items-center justify-center rounded-full bg-primary text-white">
                <UserRound className="size-5" />
                <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
              </span>
            </div>
          </div>
        </header>

        <main className="pb-16 lg:pb-0">
          {session.storeStatus === 'nonaktif' && (
            <div className="border-b border-red-200 bg-red-50 px-5 py-3 text-[12px] leading-relaxed text-red-800 sm:px-8">
              <span className="font-bold">Toko sedang nonaktif.</span> Panel staf berada dalam mode
              baca-saja. Pesanan dan stok tetap dapat dilihat, tetapi aksi perubahan dinonaktifkan.
            </div>
          )}
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="grid h-16 grid-cols-5">
          {navigation.slice(0, 4).map(({ shortLabel, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
                  isActive ? 'text-primary' : 'text-slate-500'
                }`
              }
            >
              <Icon className="size-5" />
              {shortLabel}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-500"
          >
            <Menu className="size-5" />
            Menu
          </button>
        </div>
      </nav>
    </div>
  )
}
