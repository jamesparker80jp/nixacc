import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, Play, Trash2, RotateCcw, Plus, CheckCircle2,
  XCircle, Clock, AlertTriangle, Globe,
} from "lucide-react";

interface IndexingSettings {
  id: number;
  dailyLimit: number;
  isEnabled: boolean;
  lastRunAt: string | null;
}

interface IndexingStats {
  total: number;
  pending: number;
  submitted: number;
  success: number;
  failed: number;
  todaySubmitted: number;
}

interface QueueItem {
  id: number;
  toolId: number;
  url: string;
  status: string;
  scheduledAt: string | null;
  submittedAt: string | null;
  response: string | null;
  createdAt: string;
  toolName: string;
  toolSlug: string;
}

type Tool = { id: number; name: string; slug: string; status: string };

export default function AdminIndexingPage() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dailyLimitInput, setDailyLimitInput] = useState<string>("");
  const [showAddTools, setShowAddTools] = useState(false);
  const [selectedToolIds, setSelectedToolIds] = useState<number[]>([]);
  const [scheduleDate, setScheduleDate] = useState("");

  const settingsQuery = useQuery<{ settings: IndexingSettings; stats: IndexingStats; configured: boolean }>({
    queryKey: ["/api/admin/indexing/settings"],
  });

  const queueQuery = useQuery<QueueItem[]>({
    queryKey: ["/api/admin/indexing/queue"],
  });

  const toolsQuery = useQuery<Tool[]>({
    queryKey: ["/api/tools", "admin"],
    queryFn: () => fetch("/api/tools?includeDrafts=true").then(r => r.json()),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (data: Partial<{ dailyLimit: number; isEnabled: boolean }>) => {
      const res = await apiRequest("PUT", "/api/admin/indexing/settings", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
      toast({ title: "Settings updated" });
    },
    onError: () => toast({ title: "Failed to update settings", variant: "destructive" }),
  });

  const addToQueueMutation = useMutation({
    mutationFn: async (data: { toolIds: number[]; scheduledAt?: string }) => {
      const res = await apiRequest("POST", "/api/admin/indexing/queue", data);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
      toast({ title: `Added ${data.added} tool(s) to queue` });
      setSelectedToolIds([]);
      setShowAddTools(false);
    },
    onError: () => toast({ title: "Failed to add to queue", variant: "destructive" }),
  });

  const [addAllLoading, setAddAllLoading] = useState(false);
  const handleAddAll = async () => {
    console.log("[Indexing] Add All Published clicked");
    setAddAllLoading(true);
    try {
      const res = await fetch("/api/admin/indexing/queue/add-all", {
        method: "POST",
        credentials: "include",
      });
      console.log("[Indexing] Add All response status:", res.status);
      if (!res.ok) {
        const errText = await res.text();
        console.error("[Indexing] Add All error response:", errText);
        toast({ title: "Failed to add tools", variant: "destructive" });
        return;
      }
      const data = await res.json();
      console.log("[Indexing] Add All result:", data);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
      toast({ title: `Added ${data.added} tools (${data.skipped} already in queue)` });
    } catch (err) {
      console.error("[Indexing] Add All exception:", err);
      toast({ title: "Failed to add tools", variant: "destructive" });
    } finally {
      setAddAllLoading(false);
    }
  };

  const removeFromQueueMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `/api/admin/indexing/queue/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
    },
  });

  const retryMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/admin/indexing/queue/${id}/retry`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
      toast({ title: "Item reset to pending" });
    },
  });

  const runNowMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/indexing/run-now");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/indexing/settings"] });
      const parts = [];
      if (data.autoAdded > 0) parts.push(`${data.autoAdded} tools added to queue`);
      parts.push(`${data.succeeded} succeeded, ${data.failed} failed`);
      toast({ title: parts.join(" · ") });
    },
    onError: () => toast({ title: "Failed to run indexing", variant: "destructive" }),
  });

  const settings = settingsQuery.data?.settings;
  const stats = settingsQuery.data?.stats;
  const configured = settingsQuery.data?.configured;
  const queue = queueQuery.data || [];

  const filteredQueue = statusFilter === "all" ? queue : queue.filter(q => q.status === statusFilter);

  const publishedTools = (toolsQuery.data || []).filter(t => t.status !== "draft");
  const queueToolIds = new Set(queue.map(q => q.toolId));
  const availableTools = publishedTools.filter(t => !queueToolIds.has(t.id));

  function statusBadge(status: string) {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30" data-testid="badge-pending"><Clock className="w-2.5 h-2.5 mr-0.5" /> Pending</Badge>;
      case "submitted":
        return <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30" data-testid="badge-submitted"><Globe className="w-2.5 h-2.5 mr-0.5" /> Submitted</Badge>;
      case "success":
        return <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30" data-testid="badge-success"><CheckCircle2 className="w-2.5 h-2.5 mr-0.5" /> Success</Badge>;
      case "failed":
        return <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/30" data-testid="badge-failed"><XCircle className="w-2.5 h-2.5 mr-0.5" /> Failed</Badge>;
      default:
        return <Badge variant="outline" className="text-[10px]">{status}</Badge>;
    }
  }

  if (settingsQuery.isLoading) {
    return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight" data-testid="text-indexing-title">Google Indexing</h1>
        <p className="text-muted-foreground text-sm mt-1">Manage Google Indexing API submissions with daily limits and scheduling.</p>
      </div>

      {!configured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-4 mb-5" data-testid="warning-not-configured">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Google Service Account Not Configured</p>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                Set the <code className="bg-amber-100 dark:bg-amber-500/20 px-1 rounded text-[11px]">GOOGLE_SERVICE_ACCOUNT_KEY</code> environment variable with your Google service account JSON key. The service account needs the Indexing API enabled.
              </p>
            </div>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-border bg-card p-5 mb-5" data-testid="section-settings">
        <h2 className="font-semibold text-lg mb-3">Settings</h2>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Auto-Indexing</label>
            <Button
              variant={settings?.isEnabled ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              onClick={() => updateSettingsMutation.mutate({ isEnabled: !settings?.isEnabled })}
              disabled={updateSettingsMutation.isPending}
              data-testid="button-toggle-indexing"
            >
              {settings?.isEnabled ? (
                <><CheckCircle2 className="w-3.5 h-3.5" /> Enabled</>
              ) : (
                <><XCircle className="w-3.5 h-3.5" /> Disabled</>
              )}
            </Button>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Daily Limit</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="1"
                max="200"
                className="w-20 text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                value={dailyLimitInput || settings?.dailyLimit || ""}
                onChange={(e) => setDailyLimitInput(e.target.value)}
                onBlur={() => {
                  const v = parseInt(dailyLimitInput);
                  if (v && v !== settings?.dailyLimit) {
                    updateSettingsMutation.mutate({ dailyLimit: v });
                  }
                  setDailyLimitInput("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const v = parseInt(dailyLimitInput);
                    if (v && v !== settings?.dailyLimit) updateSettingsMutation.mutate({ dailyLimit: v });
                    setDailyLimitInput("");
                  }
                }}
                data-testid="input-daily-limit"
              />
              <span className="text-xs text-muted-foreground">URLs/day</span>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Today</label>
            <span className="text-sm font-medium" data-testid="text-today-count">
              {stats?.todaySubmitted ?? 0} / {settings?.dailyLimit ?? 10} submitted
            </span>
          </div>
          <div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => runNowMutation.mutate()}
              disabled={runNowMutation.isPending}
              data-testid="button-run-now"
            >
              {runNowMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Run Now
            </Button>
          </div>
        </div>
        {settings?.lastRunAt && (
          <p className="text-[11px] text-muted-foreground mt-2" data-testid="text-last-run">
            Last run: {new Date(settings.lastRunAt).toLocaleString()}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 mb-5" data-testid="section-stats">
        <h2 className="font-semibold text-lg mb-3">Overview</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Total", value: stats?.total ?? 0, color: "text-foreground" },
            { label: "Pending", value: stats?.pending ?? 0, color: "text-amber-600 dark:text-amber-400" },
            { label: "Submitted", value: stats?.submitted ?? 0, color: "text-blue-600 dark:text-blue-400" },
            { label: "Success", value: stats?.success ?? 0, color: "text-emerald-600 dark:text-emerald-400" },
            { label: "Failed", value: stats?.failed ?? 0, color: "text-red-600 dark:text-red-400" },
          ].map((s) => (
            <div key={s.label} className="text-center p-3 rounded-lg bg-muted/50">
              <p className={`text-2xl font-bold ${s.color}`} data-testid={`stat-${s.label.toLowerCase()}`}>{s.value}</p>
              <p className="text-[11px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5" data-testid="section-queue">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-lg">Queue</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => setShowAddTools(!showAddTools)} data-testid="button-add-tools">
              <Plus className="w-3 h-3" /> Add Tools
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={handleAddAll}
              disabled={addAllLoading}
              data-testid="button-add-all"
            >
              {addAllLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
              Add All Published
            </Button>
          </div>
        </div>

        {showAddTools && (
          <div className="mb-4 p-3 rounded-lg border border-border bg-muted/30" data-testid="section-add-tools">
            <p className="text-xs text-muted-foreground mb-2">Select tools to add to the indexing queue:</p>
            <div className="max-h-40 overflow-y-auto mb-3 space-y-1">
              {availableTools.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">All published tools are already in the queue.</p>
              ) : (
                availableTools.map(t => (
                  <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 px-2 py-1 rounded">
                    <input
                      type="checkbox"
                      checked={selectedToolIds.includes(t.id)}
                      onChange={() => setSelectedToolIds(prev => prev.includes(t.id) ? prev.filter(x => x !== t.id) : [...prev, t.id])}
                      className="w-3.5 h-3.5 accent-primary"
                    />
                    {t.name}
                  </label>
                ))
              )}
            </div>
            <div className="flex items-end gap-3">
              <div>
                <label className="text-[10px] text-muted-foreground block mb-0.5">Schedule (optional)</label>
                <input
                  type="datetime-local"
                  className="text-xs border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  data-testid="input-schedule-date"
                />
              </div>
              <Button
                size="sm"
                className="gap-1 text-xs"
                disabled={selectedToolIds.length === 0 || addToQueueMutation.isPending}
                onClick={() => addToQueueMutation.mutate({ toolIds: selectedToolIds, scheduledAt: scheduleDate || undefined })}
                data-testid="button-add-selected"
              >
                {addToQueueMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                Add {selectedToolIds.length} Tool{selectedToolIds.length !== 1 ? "s" : ""}
              </Button>
            </div>
          </div>
        )}

        <div className="flex gap-1.5 mb-3">
          {["all", "pending", "success", "failed"].map(f => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                statusFilter === f ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
              data-testid={`filter-${f}`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              {f !== "all" && stats ? ` (${(stats as any)[f] ?? 0})` : ""}
            </button>
          ))}
        </div>

        {queueQuery.isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : filteredQueue.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8" data-testid="text-empty-queue">
            {statusFilter === "all" ? "No items in the indexing queue. Add tools to get started." : `No ${statusFilter} items.`}
          </p>
        ) : (
          <div className="space-y-1">
            {filteredQueue.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-2 px-2 rounded-lg hover:bg-muted/30 transition-colors" data-testid={`queue-item-${item.id}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">{item.toolName}</span>
                    {statusBadge(item.status)}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">{item.url}</p>
                  {item.scheduledAt && (
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Scheduled: {new Date(item.scheduledAt).toLocaleString()}
                    </p>
                  )}
                  {item.submittedAt && (
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Submitted: {new Date(item.submittedAt).toLocaleString()}
                    </p>
                  )}
                  {item.response && item.status === "failed" && (
                    <p className="text-[10px] text-red-500 dark:text-red-400 mt-0.5 truncate max-w-md" title={item.response}>
                      {item.response.slice(0, 120)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {item.status === "failed" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() => retryMutation.mutate(item.id)}
                      disabled={retryMutation.isPending}
                      title="Retry"
                      data-testid={`button-retry-${item.id}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeFromQueueMutation.mutate(item.id)}
                    disabled={removeFromQueueMutation.isPending}
                    title="Remove"
                    data-testid={`button-remove-${item.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
