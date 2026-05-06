import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { RefreshCw, AlertTriangle, TrendingUp, Trash2 } from "lucide-react";
import type { KeywordVolumeWithTool } from "@shared/schema";

export default function AdminSeoPage() {
  const { toast } = useToast();

  const { data: status } = useQuery<{ configured: boolean }>({
    queryKey: ["/api/admin/seo/status"],
  });

  const { data: volumes, isLoading } = useQuery<KeywordVolumeWithTool[]>({
    queryKey: ["/api/admin/seo/volumes"],
  });

  const fetchAllMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/admin/seo/fetch-volumes"),
    onSuccess: async (res) => {
      const data = await res.json();
      toast({ title: "Volumes updated", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/volumes"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/admin/seo/volumes/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/volumes"] });
    },
  });

  function formatVolume(vol: number | null): string {
    if (vol === null || vol === undefined) return "—";
    return vol.toLocaleString();
  }

  function formatDate(dateStr: string | Date | null): string {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold" data-testid="text-seo-title">SEO</h1>
        <p className="text-sm text-muted-foreground mt-1">Track keyword search volumes for your tools (USA, monthly)</p>
      </div>

      {status && !status.configured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/20 p-4 mb-6 flex items-start gap-3" data-testid="alert-api-key-missing">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">API Key Required</p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
              Add your SE Ranking API key as <code className="bg-amber-100 dark:bg-amber-500/20 px-1 rounded">SERANKING_API_KEY</code> in Secrets to start tracking keyword volumes.
            </p>
          </div>
        </div>
      )}

      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            Keyword Volumes
          </h2>
          <Button
            onClick={() => fetchAllMutation.mutate()}
            disabled={fetchAllMutation.isPending || (status && !status.configured)}
            size="sm"
            data-testid="button-fetch-volumes"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${fetchAllMutation.isPending ? "animate-spin" : ""}`} />
            {fetchAllMutation.isPending ? "Fetching..." : "Fetch All Volumes"}
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : volumes && volumes.length > 0 ? (
          <div className="rounded-xl border border-border/60 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="table-keyword-volumes">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tool Name</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Keyword</th>
                    <th className="text-right px-4 py-3 font-medium text-muted-foreground">Monthly Volume</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Last Checked</th>
                    <th className="text-right px-4 py-3 font-medium text-muted-foreground w-16"></th>
                  </tr>
                </thead>
                <tbody>
                  {volumes.map((vol) => (
                    <tr key={vol.id} className="border-b border-border/40 hover:bg-muted/20 transition-colors" data-testid={`row-volume-${vol.id}`}>
                      <td className="px-4 py-3 font-medium">{vol.toolName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{vol.keyword}</td>
                      <td className="px-4 py-3 text-right">
                        {vol.volume !== null && vol.volume !== undefined ? (
                          <Badge
                            className={`font-mono no-default-active-elevate ${
                              vol.volume >= 10000
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20"
                                : vol.volume >= 1000
                                ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20"
                                : "bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-500/10 dark:text-gray-400 dark:border-gray-500/20"
                            }`}
                            data-testid={`badge-volume-${vol.id}`}
                          >
                            {formatVolume(vol.volume)}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-xs">{formatDate(vol.lastCheckedAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onClick={() => deleteMutation.mutate(vol.id)}
                          data-testid={`button-delete-volume-${vol.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-muted/20 border-t border-border/40">
              <p className="text-xs text-muted-foreground">{volumes.length} keyword{volumes.length !== 1 ? "s" : ""} tracked</p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-8 text-center" data-testid="empty-volumes">
            <TrendingUp className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No keyword volumes tracked yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Click "Fetch All Volumes" to get search volume data for your tools.</p>
          </div>
        )}
      </section>
    </div>
  );
}
