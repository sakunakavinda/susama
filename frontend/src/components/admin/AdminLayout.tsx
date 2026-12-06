import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import {
  HiOutlineSquares2X2,
  HiOutlineShoppingBag,
  HiOutlineSparkles,
  HiOutlineTag,
  HiOutlineStar,
  HiOutlineCog6Tooth,
  HiOutlineEnvelope,
  HiOutlineArrowRightOnRectangle,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineBars3,
  HiOutlineXMark,
  HiOutlineShieldCheck,
  HiOutlineChevronLeft,
  HiOutlineChevronRight
} from 'react-icons/hi2';

interface NavGroup {
  label: string;
  items: {
    name: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
  }[];
}

export default function AdminLayout() {
  const { adminUser, isAuthenticated, logout, checkAuth } = useAdminStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);

  const isDashboardRoute =
    location.pathname === '/admin' ||
    location.pathname === '/admin/' ||
    location.pathname === '/admin/dashboard';

  // Authenticate on mount
  useEffect(() => {
    let mounted = true;
    const verifySession = async () => {
      try {
        const isValid = await checkAuth();
        if (mounted && !isValid) {
          navigate('/admin/login', { replace: true, state: { from: location.pathname } });
        }
      } catch (err) {
        console.error('Admin session verification error:', err);
        if (mounted) {
          navigate('/admin/login', { replace: true, state: { from: location.pathname } });
        }
      } finally {
        if (mounted) {
          setIsVerifying(false);
        }
      }
    };
    verifySession();
    return () => {
      mounted = false;
    };
  }, [checkAuth, navigate, location.pathname]);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  if (isVerifying) {
    return (
      <div className="min-h-screen bg-[#0F1115] flex flex-col items-center justify-center text-stone-300">
        <div className="w-12 h-12 border-2 border-brand-primary/20 border-t-brand-primary rounded-full animate-spin mb-4"></div>
        <p className="text-xs uppercase tracking-widest font-mono text-stone-400">Verifying Executive Session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const navGroups: NavGroup[] = [
    {
      label: 'OVERVIEW',
      items: [{ name: 'Dashboard', path: '/admin', icon: HiOutlineSquares2X2, exact: true }]
    },
    {
      label: 'SALES',
      items: [{ name: 'Orders Pipeline', path: '/admin/orders', icon: HiOutlineShoppingBag }]
    },
    {
      label: 'CATALOGUE',
      items: [
        { name: 'Product Catalog', path: '/admin/products', icon: HiOutlineSparkles },
        { name: 'Categories', path: '/admin/categories', icon: HiOutlineTag }
      ]
    },
    {
      label: 'CUSTOMERS & ENGAGEMENT',
      items: [
        { name: 'Review Moderation', path: '/admin/reviews', icon: HiOutlineStar },
        { name: 'VIP Subscribers', path: '/admin/newsletter', icon: HiOutlineEnvelope }
      ]
    },
    {
      label: 'CONFIGURATION',
      items: [{ name: 'Store & Bank Settings', path: '/admin/settings', icon: HiOutlineCog6Tooth }]
    }
  ];

  return (
    <div className="min-h-screen bg-[#0E1015] text-stone-100 flex flex-col md:flex-row font-body antialiased selection:bg-[#B48346] selection:text-white">
      {/* Mobile Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed md:sticky top-0 left-0 bottom-0 z-50
          ${sidebarCollapsed ? 'md:w-20 w-72' : 'w-72'} bg-[#141820] border-r border-stone-800/80
          flex flex-col justify-between
          transition-all duration-300 ease-in-out
          ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
          h-screen overflow-y-auto
        `}
      >
        {/* Brand Header & Navigation */}
        <div>
          <div
            className={`p-5 border-b border-stone-800/80 flex items-center ${
              sidebarCollapsed ? 'md:justify-center justify-between' : 'justify-between'
            }`}
          >
            <Link to="/admin" className={`flex flex-col ${sidebarCollapsed ? 'md:items-center' : ''}`}>
              <span className="font-heading text-2xl tracking-[0.2em] font-light text-stone-100 flex items-center gap-2">
                {sidebarCollapsed ? (
                  <>
                    <span className="md:hidden flex items-center gap-2">
                      SUSÁMÁ
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B48346]"></span>
                    </span>
                    <span className="hidden md:inline-flex items-center gap-1 tracking-normal text-xl">
                      S<span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B48346]"></span>
                    </span>
                  </>
                ) : (
                  <>
                    SUSÁMÁ
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B48346]"></span>
                  </>
                )}
              </span>
              {!sidebarCollapsed && (
                <span className="text-[10px] tracking-widest uppercase font-mono text-[#B48346] mt-0.5 font-medium">
                  Executive Portal
                </span>
              )}
            </Link>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden md:inline-flex p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/80 transition-colors cursor-pointer"
              >
                {sidebarCollapsed ? (
                  <HiOutlineChevronRight className="w-4 h-4" />
                ) : (
                  <HiOutlineChevronLeft className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="md:hidden text-stone-400 hover:text-white p-1"
                aria-label="Close navigation menu"
              >
                <HiOutlineXMark className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Grouped Nav Items */}
          <nav className="p-3 space-y-4">
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                {!sidebarCollapsed ? (
                  <p className="px-3 pt-1 pb-1 text-[10px] font-mono uppercase tracking-[0.14em] text-stone-400">
                    {group.label}
                  </p>
                ) : (
                  <div className="hidden md:block border-t border-stone-800/70 mx-2 my-1" />
                )}

                {group.items.map((link) => {
                  const Icon = link.icon;
                  const isActive = link.exact
                    ? location.pathname === link.path || location.pathname === '/admin/dashboard'
                    : location.pathname.startsWith(link.path);

                  return (
                    <NavLink
                      key={link.path}
                      to={link.path}
                      title={sidebarCollapsed ? link.name : undefined}
                      className={`
                        flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200
                        ${sidebarCollapsed ? 'md:justify-center md:px-2' : ''}
                        ${
                          isActive
                            ? 'bg-gradient-to-r from-[#B48346]/25 to-[#B48346]/5 text-[#F3C082] border-l-4 border-[#B48346] shadow-sm'
                            : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/50 border-l-4 border-transparent'
                        }
                      `}
                    >
                      <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-[#F3C082]' : 'text-stone-400'}`} />
                      <span className={sidebarCollapsed ? 'md:hidden truncate' : 'truncate'}>{link.name}</span>
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer / User & Logout */}
        <div className="p-3.5 border-t border-stone-800/80 bg-[#11141A]/60 space-y-3">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            title="Live Storefront"
            className={`flex items-center ${
              sidebarCollapsed ? 'md:justify-center justify-between' : 'justify-between'
            } w-full px-3 py-2.5 rounded-lg bg-stone-900/60 hover:bg-stone-800/80 text-xs text-stone-300 hover:text-white border border-stone-800/80 transition-colors`}
          >
            <span className="flex items-center gap-2">
              <HiOutlineArrowTopRightOnSquare className="w-4 h-4 text-[#B48346] flex-shrink-0" />
              <span className={sidebarCollapsed ? 'md:hidden' : ''}>Live Storefront</span>
            </span>
            <span
              className={`${
                sidebarCollapsed ? 'md:hidden' : ''
              } text-[10px] uppercase font-mono text-stone-300 bg-stone-800 px-2 py-0.5 rounded`}
            >
              Preview
            </span>
          </Link>

          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'md:flex-col md:gap-2 justify-between' : 'justify-between'
            } pt-1`}
          >
            <div className={`flex items-center gap-2.5 overflow-hidden ${sidebarCollapsed ? 'md:justify-center' : ''}`}>
              <div className="w-9 h-9 rounded-full bg-[#B48346]/20 border border-[#B48346]/30 flex items-center justify-center text-[#F3C082] font-heading font-medium text-sm flex-shrink-0">
                {adminUser?.name?.charAt(0) || 'A'}
              </div>
              <div className={`overflow-hidden ${sidebarCollapsed ? 'md:hidden' : ''}`}>
                <p className="text-xs font-medium text-stone-200 truncate">{adminUser?.name || 'Administrator'}</p>
                <p className="text-[10px] text-stone-400 font-mono truncate">{adminUser?.email || 'admin@susama.lk'}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (window.confirm('Are you sure you want to sign out?')) {
                  logout();
                  navigate('/admin/login');
                }
              }}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 text-stone-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors flex-shrink-0 cursor-pointer"
            >
              <HiOutlineArrowRightOnRectangle className="w-5 h-5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 h-16 bg-[#141820]/95 backdrop-blur-md border-b border-stone-800/80 px-4 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800"
            >
              <HiOutlineBars3 className="w-6 h-6" />
            </button>

            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono text-stone-300 min-w-0">
              <HiOutlineShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span className="truncate">SUSÁMÁ CEYLON SECURE CONSOLE</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-stone-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>SYSTEM ONLINE</span>
            </div>

            <div className="h-4 w-px bg-stone-800 hidden sm:block"></div>

            <span className="text-xs text-stone-400 font-mono">v1.4 Enterprise</span>
          </div>
        </header>

        {/* View Container — Warm Ivory applied strictly on Dashboard route */}
        <div
          className={`flex-1 min-w-0 ${
            isDashboardRoute ? 'bg-[#FAF9F6] text-stone-900' : 'bg-[#0E1015] text-stone-100'
          }`}
        >
          <main className="p-4 sm:p-8 max-w-7xl w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
