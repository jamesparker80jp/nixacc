import { lazy, Suspense } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/components/theme-provider";
import Header from "@/components/header";
import Footer from "@/components/footer";

const Home = lazy(() => import("@/pages/home"));
const ToolDetail = lazy(() => import("@/pages/tool-detail"));
const CategoryPage = lazy(() => import("@/pages/category-page"));
const CategoriesPage = lazy(() => import("@/pages/categories-page"));
const TagsPage = lazy(() => import("@/pages/tags-page"));
const TagPage = lazy(() => import("@/pages/tag-page"));

const ComparePage = lazy(() => import("@/pages/compare"));
const AdminPage = lazy(() => import("@/pages/admin"));
const PrivacyPolicyPage = lazy(() => import("@/pages/privacy-policy"));
const NotFound = lazy(() => import("@/pages/not-found"));

function Router() {
  return (
    <Suspense fallback={<div className="flex-1 flex items-center justify-center p-8">Loading...</div>}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/tools/:slug" component={ToolDetail} />
        <Route path="/categories" component={CategoriesPage} />
        <Route path="/category/:slug" component={CategoryPage} />
        <Route path="/tags" component={TagsPage} />
        <Route path="/tag/:slug" component={TagPage} />

        <Route path="/compare/:slugs" component={ComparePage} />
        <Route path="/privacy-policy" component={PrivacyPolicyPage} />
        <Route path="/admin" component={AdminPage} />
        <Route path="/admin/:rest*" component={AdminPage} />
        <Route path="/:locale/tools/:slug" component={ToolDetail} />
        <Route path="/:locale/categories" component={CategoriesPage} />
        <Route path="/:locale/category/:slug" component={CategoryPage} />
        <Route path="/:locale/tags" component={TagsPage} />
        <Route path="/:locale/tag/:slug" component={TagPage} />

        <Route path="/:locale/compare/:slugs" component={ComparePage} />
        <Route path="/:locale" component={Home} />
        <Route path="*" component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <div className="min-h-screen bg-background text-foreground flex flex-col">
          <Header />
          <main className="flex-1">
            <Router />
          </main>
          <Footer />
        </div>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
