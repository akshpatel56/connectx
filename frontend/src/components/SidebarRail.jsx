import React from "react";
import {
  CircleDashed,
  MessageCircle,
  Moon,
  Phone,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import Avatar from "./Avatar";
import BrandLogo from "./BrandLogo";

export default function SidebarRail({
  activeTab,
  onSelectTab,
  unreadTotal,
  missedCalls,
  hasUnseenStatus,
  theme,
  onToggleTheme,
  user,
  wsStatus,
}) {
  const navItems = [
    { id: "chats", label: "Chats", icon: MessageCircle, badge: unreadTotal },
    { id: "status", label: "Status", icon: CircleDashed, dot: hasUnseenStatus },
    { id: "calls", label: "Calls", icon: Phone, badge: missedCalls },
    { id: "contacts", label: "Contacts", icon: Users, badge: 0 },
  ];

  const statusColor =
    wsStatus === "connected"
      ? "bg-[#25D366]"
      : wsStatus === "connecting"
      ? "bg-amber-400"
      : "bg-rose-500";

  return (
    <aside className="hidden md:flex flex-col items-center justify-between w-[68px] shrink-0 py-4 bg-cx-rail border-r border-cx-border select-none">
      <div className="flex flex-col items-center gap-5">
        <div className="relative" title={`ConnectX • ${wsStatus}`}>
          <BrandLogo size={38} />
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-cx-rail ${statusColor}`}
          />
        </div>

        <nav className="flex flex-col items-center gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={item.label}
                className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                  active
                    ? "bg-cx-emerald/15 text-cx-emerald"
                    : "text-cx-muted hover:bg-cx-hover hover:text-cx-ink"
                }`}
              >
                <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.2 : 1.8} />
                {item.badge > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-cx-emerald text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
                {item.dot && (
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#25D366] ring-2 ring-cx-rail" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-cx-muted hover:bg-cx-hover hover:text-cx-ink transition"
        >
          {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("settings")}
          title="Settings"
          className={`w-11 h-11 rounded-2xl flex items-center justify-center transition ${
            activeTab === "settings"
              ? "bg-cx-emerald/15 text-cx-emerald"
              : "text-cx-muted hover:bg-cx-hover hover:text-cx-ink"
          }`}
        >
          <Settings className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("profile")}
          title="My Profile"
          className={`mt-1 p-0.5 rounded-full transition ring-2 ${
            activeTab === "profile" ? "ring-cx-emerald" : "ring-transparent hover:ring-cx-border"
          }`}
        >
          <Avatar user={user} size="sm" showStatus />
        </button>
      </div>
    </aside>
  );
}
