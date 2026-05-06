import { lazy, Suspense, useEffect } from "react";
import { Switch, Route, Link, useLocation } from "wouter";
import { Wrench, FolderOpen, Hash, Settings, Loader2, Search, BarChart3 } from "lucide-react";

const AdminToolsPage = lazy(() => import("@/pages/admin/tools"));
const AdminCategoriesPage = lazy(() => import("@/pages/admin/categories"));
const AdminTagsPage = lazy(() => import("@/pages/admin/tags"));

const AdminSettingsPage = lazy(() => import("@/pages/admin/settings"));
const AdminIndexingPage = lazy(() => import("@/pages/admin/indexing"));
const AdminSeoPage = lazy(() => import("@/pages/admin/seo"));

const NAV_ITEMS = [
  { path: "/admin", label: "Tools", icon: Wrench, matchExact: true },
  { path: "/admin/categories", label: "Categories", icon: FolderOpen },
  { path: "/admin/tags", label: "Tags", icon: Hash },

  { path: "/admin/indexing", label: "Indexing", icon: Search },
  { path: "/admin/seo", label: "SEO", icon: BarChart3 },
  { path: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminPage() {
  const [location] = useLocation();

  useEffect(() => {
    localStorage.setItem("nixron_admin", "1");
  }, []);

  function isActive(item: typeof NAV_ITEMS[number]) {
    if (item.matchExact) return location === "/admin" || location === "/admin/";
    return location.startsWith(item.path);
  }

  return (
    <div className="flex flex-col sm:flex-row flex-1">
      <aside className="w-56 flex-shrink-0 border-r border-border bg-card/50 p-4 hidden sm:block" data-testid="admin-sidebar">
        <div className="mb-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-3">Admin</h2>
        </div>
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link key={item.path} href={item.path}>
                <span
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                  data-testid={`nav-${item.label.toLowerCase()}`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="sm:hidden border-b border-border bg-card/50 w-full">
        <nav className="flex gap-1 px-3 py-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link key={item.path} href={item.path}>
                <span
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                  data-testid={`nav-mobile-${item.label.toLowerCase()}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <main className="flex-1 p-6 max-w-5xl">
        <Suspense fallback={<div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>}>
          <Switch>
            <Route path="/admin" component={AdminToolsPage} />
            <Route path="/admin/categories" component={AdminCategoriesPage} />
            <Route path="/admin/tags" component={AdminTagsPage} />

            <Route path="/admin/indexing" component={AdminIndexingPage} />
            <Route path="/admin/seo" component={AdminSeoPage} />
            <Route path="/admin/settings" component={AdminSettingsPage} />
            <Route path="*">{() => { window.location.href = "/admin"; return null; }}</Route>
          </Switch>
        </Suspense>
      </main>
    </div>
  );
}