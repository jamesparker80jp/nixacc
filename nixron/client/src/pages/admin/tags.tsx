import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Loader2, X, Save, Pencil } from "lucide-react";

const CANONICAL_TAGS = new Set([
  "Image Generator", "Video Generator", "AI Detector", "Text Humanizer",
  "3D Generator", "Translator", "Logo Generator", "Image Editor",
  "Video Editor", "NSFW AI", "AI Writer", "Website Builder", "AI SEO",
  "Voice Generator", "Headshot Generator", "AI Girlfriend", "Music Generator",
  "Note Taker", "AI Accounting", "Resume Builder", "AI Research", "Podcasts",
  "Interior Design", "AI Search", "Presentation Maker", "Trading Bot",
  "Prompt Generator", "Copywriting", "App Builder", "Chatbot", "Code Generator",
  "AI Stocks", "AI ETF", "AI Assistant", "Speech to Text",
  "AI Avatar", "AI Summarizer", "PDF AI", "Email Marketing",
  "Developer Tools", "Data & Analytics", "Lead Generation", "CRM Tool",
  "Design & UI", "Social Media", "Marketing Automation", "Workflow Automation",
  "No-Code Automation", "Customer Support", "Chatbot Builder",
]);

interface TagInfo {
  name: string;
  slug: string;
  count: number;
}

function TagRow({ tag }: { tag: TagInfo }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newName, setNewName] = useState(tag.name);

  const renameMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", "/api/admin/tags/rename", { oldName: tag.name, newName: newName.trim() });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      setEditing(false);
      toast({ title: "Tag renamed", description: `Updated across ${data.updated} tool(s).` });
    },
    onError: (e: Error) => toast({ title: "Rename failed", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", `/api/admin/tags/${tag.slug}`);
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      toast({ title: "Tag deleted", description: `Removed from ${data.updated} tool(s).` });
    },
    onError: (e: Error) => { setConfirmDelete(false); toast({ title: "Delete failed", description: e.message, variant: "destructive" }); },
  });

  return (
    <div className="border border-border/60 rounded-lg p-3 bg-card" data-testid={`tag-row-${tag.slug}`}>
      {!editing ? (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-medium text-sm truncate">{tag.name}</span>
            {CANONICAL_TAGS.has(tag.name) && (
              <span className="text-[10px] font-semibold leading-none bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 w-4 h-4 rounded flex items-center justify-center flex-shrink-0" title="Fixed tag">f</span>
            )}
            <span className="text-xs text-muted-foreground truncate hidden sm:block">/{tag.slug}</span>
            <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{tag.count} {tag.count === 1 ? "tool" : "tools"}</span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => {
              setNewName(tag.name);
              setEditing(true); setConfirmDelete(false);
            }} data-testid={`button-edit-tag-${tag.slug}`}>
              <Pencil className="w-3.5 h-3.5" />
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending} data-testid={`button-confirm-del-tag-${tag.slug}`}>
                  {deleteMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
                </Button>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setConfirmDelete(false)} data-testid={`button-cancel-del-tag-${tag.slug}`}><X className="w-3 h-3" /></Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)} data-testid={`button-delete-tag-${tag.slug}`}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Tag Name</label>
            <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus data-testid="input-tag-name" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" className="h-7 text-xs gap-1" onClick={() => renameMutation.mutate()} disabled={renameMutation.isPending || !newName.trim() || newName.trim() === tag.name} data-testid="button-save-tag">
              {renameMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
            </Button>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditing(false)} data-testid="button-cancel-tag">Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminTagsPage() {
  const { data: tags, isLoading } = useQuery<TagInfo[]>({
    queryKey: ["/api/tags"],
  });

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight" data-testid="text-admin-tags-title">Tags</h1>
        <p className="text-muted-foreground text-sm mt-1">Manage tool tags. Tags are created automatically when tools are generated.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        {isLoading ? (
          <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}</div>
        ) : !tags || tags.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No tags found. Tags are created automatically when tools are generated.</p>
        ) : (
          <div className="space-y-2">
            {tags.map((tag) => <TagRow key={tag.slug} tag={tag} />)}
          </div>
        )}
      </div>
    </div>
  );
}
