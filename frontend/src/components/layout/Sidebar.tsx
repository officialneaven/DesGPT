import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Settings, FileImage, PenTool, Download } from 'lucide-react';

const navItems = [
  { to: '/brochure', icon: FileImage, label: 'Brochure Studio', accent: 'teal' as const },
  { to: '/builder', icon: PenTool, label: 'Template Builder', accent: 'teal' as const },
];

const accentClasses = {
  teal: {
    text: 'text-teal-400',
    bg: 'bg-teal-600/20 border border-teal-500/30',
  },
};

export default function Sidebar() {
  const location = useLocation();
  const isOnBuilder = location.pathname === '/builder';

  const handleExport = () => {
    // Import builder store lazily to avoid circular deps
    import('../../builder/builderStore').then(({ useBuilderStore }) => {
      useBuilderStore.getState().setExportModalOpen(true);
    });
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-16 flex flex-col items-center py-4 bg-[#0d0d14] border-r border-slate-800/50 z-50">
      {/* Logo */}
      <div className="mb-8">
        <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-teal-600 to-cyan-500 flex items-center justify-center">
          <FileImage className="h-5 w-5 text-white" />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-2">
        {navItems.map(({ to, icon: Icon, label, accent }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `group relative flex items-center justify-center h-11 w-11 rounded-lg transition-all duration-200 ${
                isActive
                  ? accentClasses[accent].text
                  : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active"
                    className={`absolute inset-0 rounded-lg ${accentClasses[accent].bg}`}
                    transition={{ duration: 0.2 }}
                  />
                )}
                <Icon className="h-5 w-5 relative z-10" />
                {/* Tooltip */}
                <span className="absolute left-full ml-3 px-2 py-1 rounded bg-slate-800 text-xs text-slate-200 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-50">
                  {label}
                </span>
              </>
            )}
          </NavLink>
        ))}

        {/* Export button — only visible on Builder page */}
        {isOnBuilder && (
          <button
            type="button"
            onClick={handleExport}
            className="group relative flex items-center justify-center h-11 w-11 rounded-lg text-slate-500 hover:text-teal-400 hover:bg-teal-600/10 transition-all duration-200"
          >
            <Download className="h-5 w-5" />
            <span className="absolute left-full ml-3 px-2 py-1 rounded bg-slate-800 text-xs text-slate-200 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-50">
              Export / Save
            </span>
          </button>
        )}
      </nav>

      {/* Settings */}
      <button
        type="button"
        className="group relative flex items-center justify-center h-11 w-11 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-all duration-200"
      >
        <Settings className="h-5 w-5" />
        <span className="absolute left-full ml-3 px-2 py-1 rounded bg-slate-800 text-xs text-slate-200 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150">
          Settings
        </span>
      </button>
    </aside>
  );
}
