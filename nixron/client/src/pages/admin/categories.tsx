import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Trash2, Loader2, X, Save, Pencil, Plus, Sparkles, Languages, GripVertical,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Category, ToolWithCategory } from "@shared/schema";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { DraggableAttributes } from "@dnd-kit/core";

function toSlug(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function useGenerateMeta(setForm: (updater: (f: any) => any) => void) {
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);

  const generate = async (name: string) => {
    if (!name.trim()) {
      toast({ title: "Enter a category name first", variant: "destructive" });
      return;
    }
    setIsGenerating(true);
    try {
      const res = await apiRequest("POST", "/api/admin/categories/generate-meta", { name: name.trim() });
      if (!res.ok) throw new Error("Generation failed");
      const data = await res.json();
      setForm((f: any) => ({
        ...f,
        description: data.description || f.description,
        metaDescription: data.metaDescription || f.metaDescription,
        metaTitle: data.metaTitle || f.metaTitle,
        icon: data.icon || f.icon,
      }));
      toast({ title: "Generated", description: "Fields filled with AI-generated content." });
    } catch {
      toast({ title: "Generation failed", variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  };

  return { generate, isGenerating };
}

function SortableCategoryRow({ cat, tools }: { cat: Category; tools: ToolWithCategory[] }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: cat.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <CategoryRow cat={cat} tools={tools} dragHandleProps={{ ...attributes, ...listeners } as DragHandleProps} />
    </div>
  );
}

interface DragHandleProps extends DraggableAttributes {
  onPointerDown?: React.PointerEventHandler;
  onKeyDown?: React.KeyboardEventHandler;
}

function CategoryRow({ cat, tools, dragHandleProps }: { cat: Category; tools: ToolWithCategory[]; dragHandleProps?: DragHandleProps }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [form, setForm] = useState({
    name: cat.name, slug: cat.slug, description: cat.description ?? "", icon: cat.icon ?? "",
    metaDescription: cat.metaDescription ?? "", metaTitle: cat.metaTitle ?? "",
  });
  const { generate, isGenerating } = useGenerateMeta(setForm);

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", `/api/admin/categories/${cat.id}`, form);
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/categories"] }); setEditing(false); toast({ title: "Category saved" }); },
    onError: (e: Error) => toast({ title: "Save failed", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", `/api/admin/categories/${cat.id}`);
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/categories"] }); toast({ title: "Category deleted" }); },
    onError: (e: Error) => { setConfirmDelete(false); toast({ title: "Cannot delete", description: e.message, variant: "destructive" }); },
  });

  return (
    <div className="border border-border/60 rounded-lg p-3 bg-card" data-testid={`category-row-${cat.slug}`}>
      {!editing ? (
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button type="button" className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none" {...(dragHandleProps || {})}>
                <GripVertical className="w-4 h-4" />
              </button>
              {cat.icon && <span className="text-muted-foreground text-xs font-mono bg-muted px-1.5 py-0.5 rounded">{cat.icon}</span>}
              <span className="font-medium text-sm truncate">{cat.name}</span>
              <span className="text-xs text-muted-foreground truncate hidden sm:block">/{cat.slug}</span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5" data-testid={`badge-tool-count-${cat.slug}`}>
                {tools.length} {tools.length === 1 ? "tool" : "tools"}
              </Badge>
            </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => {
              setForm({ name: cat.name, slug: cat.slug, description: cat.description ?? "", icon: cat.icon ?? "", metaDescription: cat.metaDescription ?? "", metaTitle: cat.metaTitle ?? "" });
              setEditing(true); setConfirmDelete(false);
            }} data-testid={`button-edit-cat-${cat.slug}`}>
              <Pencil className="w-3.5 h-3.5" />
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending} data-testid={`button-confirm-del-cat-${cat.slug}`}>
                  {deleteMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
                </Button>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setConfirmDelete(false)} data-testid={`button-cancel-del-cat-${cat.slug}`}><X className="w-3 h-3" /></Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)} data-testid={`button-delete-cat-${cat.slug}`}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Name *</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} data-testid="input-cat-name" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Slug *</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} data-testid="input-cat-slug" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Icon (Lucide name)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.icon} onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))} placeholder="e.g. Code2" data-testid="input-cat-icon" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Description</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} data-testid="input-cat-description" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Meta Title (SEO)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.metaTitle} onChange={(e) => setForm((f) => ({ ...f, metaTitle: e.target.value }))} placeholder="Page title for search engines" data-testid="input-cat-meta-title" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Meta Description (SEO)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.metaDescription} onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))} data-testid="input-cat-meta" />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" className="h-7 text-xs gap-1" onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending || !form.name || !form.slug} data-testid="button-save-cat">
              {updateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => generate(form.name)}
              disabled={isGenerating || !form.name}
              data-testid="button-ai-generate-cat"
            >
              {isGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} AI Generate
            </Button>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditing(false)} data-testid="button-cancel-cat">Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddCategoryRow() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", description: "", icon: "", metaDescription: "", metaTitle: "" });
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const { generate, isGenerating } = useGenerateMeta(setForm);

  const handleNameChange = (name: string) => {
    setForm((f) => ({ ...f, name, ...(slugManuallyEdited ? {} : { slug: toSlug(name) }) }));
  };
  const handleSlugChange = (slug: string) => {
    setSlugManuallyEdited(true);
    setForm((f) => ({ ...f, slug }));
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/categories", form);
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      setForm({ name: "", slug: "", description: "", icon: "", metaDescription: "", metaTitle: "" });
      setSlugManuallyEdited(false);
      setOpen(false);
      toast({ title: "Category created" });
    },
    onError: (e: Error) => toast({ title: "Failed to create", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="border border-dashed border-border/60 rounded-lg p-3">
      {!open ? (
        <Button variant="ghost" size="sm" className="text-xs gap-1 text-muted-foreground hover:text-foreground w-full justify-start" onClick={() => setOpen(true)} data-testid="button-add-category">
          <Plus className="w-3.5 h-3.5" /> Add Category
        </Button>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Name *</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.name} onChange={(e) => handleNameChange(e.target.value)} placeholder="e.g. Design" autoFocus data-testid="input-new-cat-name" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Slug *</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.slug} onChange={(e) => handleSlugChange(e.target.value)} placeholder="e.g. design" data-testid="input-new-cat-slug" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Icon (Lucide name)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.icon} onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))} placeholder="e.g. Palette" data-testid="input-new-cat-icon" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Description</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Short description" data-testid="input-new-cat-description" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Meta Title (SEO)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.metaTitle} onChange={(e) => setForm((f) => ({ ...f, metaTitle: e.target.value }))} placeholder="Page title for search engines" data-testid="input-new-cat-meta-title" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Meta Description (SEO)</label>
              <input className="w-full text-sm border border-border rounded-md px-2.5 py-1.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={form.metaDescription} onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))} placeholder="For search engines" data-testid="input-new-cat-meta" />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" className="h-7 text-xs gap-1" onClick={() => createMutation.mutate()} disabled={createMutation.isPending || !form.name || !form.slug} data-testid="button-create-cat">
              {createMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} Create
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => generate(form.name)}
              disabled={isGenerating || !form.name}
              data-testid="button-ai-generate-new-cat"
            >
              {isGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} AI Generate
            </Button>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setOpen(false)} data-testid="button-cancel-new-cat">Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminCategoriesPage() {
  const { toast } = useToast();
  const [isTranslating, setIsTranslating] = useState(false);

  const { data: categories, isLoading: categoriesLoading } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: tools } = useQuery<ToolWithCategory[]>({
    queryKey: ["/api/tools", "admin"],
    queryFn: () => fetch("/api/tools?includeDrafts=true").then((r) => r.json()),
  });

  const toolsByCategory = (catId: number) => (tools ?? []).filter((t) => t.categoryId === catId);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reorderMutation = useMutation({
    mutationFn: async (orderedIds: number[]) => {
      const res = await apiRequest("PUT", "/api/admin/categories/reorder", { orderedIds });
      if (!res.ok) throw new Error("Failed to reorder");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ predicate: (q) => (q.queryKey[0] as string)?.startsWith("/api/categories") });
      toast({ title: "Order saved" });
    },
    onError: () => {
      queryClient.invalidateQueries({ predicate: (q) => (q.queryKey[0] as string)?.startsWith("/api/categories") });
      toast({ title: "Failed to save order", variant: "destructive" });
    },
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !categories) return;

    const oldIndex = categories.findIndex((c) => c.id === active.id);
    const newIndex = categories.findIndex((c) => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(categories, oldIndex, newIndex);
    queryClient.setQueryData(["/api/categories"], reordered);
    reorderMutation.mutate(reordered.map((c) => c.id));
  };

  const handleTranslateAll = async () => {
    setIsTranslating(true);
    try {
      const res = await fetch("/api/admin/categories/translate-all", { method: "POST" });
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === "done") {
              toast({ title: "Translation complete", description: `${event.done} categories translated.` });
            }
          } catch {}
        }
      }
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
    } catch {
      toast({ title: "Translation failed", variant: "destructive" });
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight" data-testid="text-admin-categories-title">Categories</h1>
          <p className="text-muted-foreground text-sm mt-1">Create, edit, and organize tool categories.</p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={handleTranslateAll} disabled={isTranslating} data-testid="button-translate-all-cats">
          {isTranslating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
          Translate All
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        {categoriesLoading ? (
          <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}</div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={(categories ?? []).map((c) => c.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {(categories ?? []).map((cat) => <SortableCategoryRow key={cat.id} cat={cat} tools={toolsByCategory(cat.id)} />)}
                <AddCategoryRow />
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}