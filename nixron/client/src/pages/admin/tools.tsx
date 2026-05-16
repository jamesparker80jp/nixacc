import React, { useState, useRef, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Trash2, Globe, Loader2, Check, X, ChevronDown, ChevronUp,
  ExternalLink, Save, Sparkles, List, Camera, Brain,
  Search, Zap, Star, ImagePlus, ImageOff, Languages, Plus, RefreshCw, Hammer,
  Send, Clock, XCircle, Download, ArrowUpCircle, CheckCircle2, BadgeCheck, MessageSquarePlus, Pencil,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ToolWithCategory, Category } from "@shared/schema";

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

function isThumIoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return lower.includes("thum.io") || lower.includes("image.thum");
}

function extractYoutubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

function isYoutubeUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "youtube.com" || host === "youtu.be";
  } catch {
    return false;
  }
}

function FaqYoutubeCard({ video }: { video: { url: string; title: string } }) {
  if (!isYoutubeUrl(video.url)) return null;
  const videoId = extractYoutubeId(video.url);
  return (
    <a
      href={video.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 mt-3 p-2.5 rounded-lg border border-border/60 bg-muted/40 hover:bg-muted transition-colors group"
    >
      {videoId && (
        <div className="relative flex-shrink-0 w-20 h-[46px] rounded overflow-hidden bg-black">
          <img
            src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`}
            alt={video.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <svg className="w-5 h-5 text-white drop-shadow" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {video.title}
        </p>
        <p className="text-[10px] text-muted-foreground mt-0.5">Watch on YouTube</p>
      </div>
    </a>
  );
}

function renderFaqPreviewMarkdown(text: string): React.ReactNode {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let listType: "ol" | "ul" | null = null;
  let key = 0;

  const boldify = (t: string): React.ReactNode => {
    const parts = t.split(/\*\*([^*]+)\*\*/);
    return parts.map((part, idx) =>
      idx % 2 === 1 ? <strong key={idx}>{part}</strong> : part
    );
  };

  const flushList = () => {
    if (listType === "ol" && listItems.length) {
      elements.push(
        <ol key={key++} className="list-decimal list-inside space-y-1 my-2 pl-1">
          {listItems}
        </ol>
      );
    } else if (listType === "ul" && listItems.length) {
      elements.push(
        <ul key={key++} className="list-disc list-inside space-y-1 my-2 pl-1">
          {listItems}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  for (const line of lines) {
    if (/^#{1,3}\s/.test(line)) {
      flushList();
      elements.push(
        <p key={key++} className="text-xs font-semibold text-foreground mt-3 mb-1 uppercase tracking-wide">
          {line.replace(/^#{1,3}\s+/, "")}
        </p>
      );
    } else if (/^\d+\.\s/.test(line)) {
      if (listType !== "ol") { flushList(); listType = "ol"; }
      const content = line.replace(/^\d+\.\s+/, "");
      listItems.push(
        <li key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(content)}
        </li>
      );
    } else if (/^[-*]\s/.test(line)) {
      if (listType !== "ul") { flushList(); listType = "ul"; }
      const content = line.replace(/^[-*]\s+/, "");
      listItems.push(
        <li key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(content)}
        </li>
      );
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      elements.push(
        <p key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(line)}
        </p>
      );
    }
  }
  flushList();
  return <>{elements}</>;
}

interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

interface GeneratedToolData {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  websiteUrl: string;
  screenshotUrl: string | null;
  pricingType: string;
  pricingDetails: string;
  hasFreeTrialOption: boolean;
  features: string[];
  useCases: string[];
  specificCategories: string[];
  categorySlug: string;
  suggestedCategory?: string | null;
  status: string;
  upvotes: number;
  tokenUsage?: TokenUsage;
}

type PipelineStep = "scraping" | "extracting" | "researching" | "generating" | "popularity" | "translating" | "done" | "error";

interface PipelineProgress {
  step: PipelineStep;
  message: string;
}

const STEP_CONFIG: Record<PipelineStep, { icon: typeof Globe; label: string }> = {
  scraping: { icon: Camera, label: "Visiting URL & Screenshot" },
  extracting: { icon: Search, label: "Extracting Content" },
  researching: { icon: Globe, label: "Researching Details" },
  generating: { icon: Brain, label: "AI Generating Data" },
  popularity: { icon: Star, label: "Estimating Popularity" },
  translating: { icon: Globe, label: "Translating" },
  done: { icon: Check, label: "Complete" },
  error: { icon: X, label: "Error" },
};

const PIPELINE_STEPS: PipelineStep[] = ["scraping", "extracting", "researching", "generating", "popularity", "translating", "done"];

function PipelineProgressBar({ currentStep }: { currentStep: PipelineStep }) {
  const currentIndex = PIPELINE_STEPS.indexOf(currentStep);

  return (
    <div className="space-y-2 py-3" data-testid="pipeline-progress">
      <div className="flex items-center gap-1.5">
        {PIPELINE_STEPS.slice(0, -1).map((step, i) => {
          const config = STEP_CONFIG[step];
          const Icon = config.icon;
          const isActive = i === currentIndex;
          const isComplete = i < currentIndex;

          return (
            <div key={step} className="flex items-center gap-1.5 flex-1">
              <div className={`flex items-center gap-1 text-xs whitespace-nowrap ${
                isComplete ? "text-primary" : isActive ? "text-foreground font-medium" : "text-muted-foreground/50"
              }`}>
                {isComplete ? (
                  <Check className="w-3.5 h-3.5 text-primary" />
                ) : isActive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Icon className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{config.label}</span>
              </div>
              {i < PIPELINE_STEPS.length - 2 && (
                <div className={`flex-1 h-px ${isComplete ? "bg-primary" : "bg-border"}`} />
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {STEP_CONFIG[currentStep]?.label || "Processing..."}
      </p>
    </div>
  );
}

function ToolPreviewCard({
  tool,
  onSave,
  onDiscard,
  isSaving,
}: {
  tool: GeneratedToolData;
  onSave: () => void;
  onDiscard: () => void;
  isSaving: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-border rounded-xl p-4 bg-card" data-testid={`preview-card-${tool.slug}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5">
            <h3 className="font-semibold text-base truncate">{tool.name}</h3>
            {tool.upvotes > 0 && (
              <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                <Star className="w-3 h-3 text-amber-500" fill="currentColor" /> {tool.upvotes}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{tool.tagline}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <Badge variant="outline" className="text-xs">{tool.pricingType}</Badge>
            <Badge variant="outline" className="text-xs">{tool.categorySlug}</Badge>
            {tool.hasFreeTrialOption && <Badge variant="outline" className="text-xs text-emerald-600">Free Trial</Badge>}
            {tool.suggestedCategory && (
              <Badge className="text-xs bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-700" data-testid={`badge-suggested-cat-${tool.slug}`}>
                New Category Query: {tool.suggestedCategory}
              </Badge>
            )}
            {tool.specificCategories?.map((sc, i) => (
              <Badge key={i} variant="outline" className="text-[10px] bg-muted/50 text-muted-foreground" data-testid={`badge-spc-${tool.slug}-${i}`}>{sc}</Badge>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5 flex-shrink-0">
          <Button
            size="sm"
            onClick={onSave}
            disabled={isSaving}
            className="text-xs gap-1"
            data-testid={`button-save-${tool.slug}`}
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            Save
          </Button>
          <Button size="sm" variant="outline" onClick={onDiscard} className="text-xs gap-1" data-testid={`button-discard-${tool.slug}`}>
            <X className="w-3 h-3" /> Discard
          </Button>
        </div>
      </div>

      {isThumIoUrl(tool.screenshotUrl) ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">
          <ImageOff className="w-4 h-4 flex-shrink-0" />
          <span>thum.io placeholder detected — will be stripped on save</span>
        </div>
      ) : tool.screenshotUrl ? (
        <div className="mt-3 rounded-lg overflow-hidden border border-border/50">
          <img
            src={tool.screenshotUrl}
            alt={`${tool.name} screenshot`}
            className="w-full h-40 object-cover object-top"
            data-testid={`img-preview-screenshot-${tool.slug}`}
          />
        </div>
      ) : null}

      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 text-xs text-muted-foreground mt-3 hover:text-foreground transition-colors"
        data-testid={`button-expand-${tool.slug}`}
      >
        {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {expanded ? "Hide details" : "Show details"}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 text-sm border-t border-border/50 pt-3">
          <div>
            <span className="font-medium text-xs text-muted-foreground uppercase tracking-wider">Description</span>
            <p className="mt-1 text-muted-foreground text-xs leading-relaxed">{tool.description}</p>
          </div>
          <div>
            <span className="font-medium text-xs text-muted-foreground uppercase tracking-wider">URL</span>
            <p className="mt-1 text-xs">{tool.websiteUrl}</p>
          </div>
          <div>
            <span className="font-medium text-xs text-muted-foreground uppercase tracking-wider">Pricing</span>
            <p className="mt-1 text-xs text-muted-foreground">{tool.pricingDetails}</p>
          </div>
          {tool.upvotes > 0 && (
            <div>
              <span className="font-medium text-xs text-muted-foreground uppercase tracking-wider">Popularity Score</span>
              <p className="mt-1 text-xs text-muted-foreground">{tool.upvotes} (estimated by Claude)</p>
            </div>
          )}
          {tool.features.length > 0 && (
            <div>
              <span className="font-medium text-xs text-muted-foreground uppercase tracking-wider">Features ({tool.features.length})</span>
              <ul className="mt-1 space-y-0.5">
                {tool.features.map((f, i) => (
                  <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                    <Check className="w-3 h-3 text-primary mt-0.5 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ExistingToolRow({
  tool,
  onDelete,
  isDeleting,
  onRegenerate,
  isRegenerating,
  regenStep,
  tokenUsage,
  allCategories,
  allTags,
  isSelected,
  onToggleSelect,
}: {
  tool: ToolWithCategory;
  onDelete: () => void;
  isDeleting: boolean;
  onRegenerate: () => void;
  isRegenerating: boolean;
  regenStep?: PipelineStep | null;
  tokenUsage?: TokenUsage;
  allCategories: Category[];
  allTags: { name: string; slug: string; count: number }[];
  isSelected: boolean;
  onToggleSelect: () => void;
}) {
  const { toast } = useToast();
  const [pasteMode, setPasteMode] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeletingScreenshot, setIsDeletingScreenshot] = useState(false);
  const [catDropOpen, setCatDropOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const catDropRef = useRef<HTMLDivElement>(null);
  const [pricingDropOpen, setPricingDropOpen] = useState(false);
  const pricingDropRef = useRef<HTMLDivElement>(null);
  const [trialDropOpen, setTrialDropOpen] = useState(false);
  const trialDropRef = useRef<HTMLDivElement>(null);
  const [activeTagDrop, setActiveTagDrop] = useState<number | null>(null);
  const [tagDropSearch, setTagDropSearch] = useState("");
  const tagDropRef = useRef<HTMLDivElement>(null);

  const [editingPricingDetails, setEditingPricingDetails] = useState(false);
  const [pricingDetailsValue, setPricingDetailsValue] = useState(tool.pricingDetails || "");
  const pricingDetailsRef = useRef<HTMLInputElement>(null);
  const [editingVotes, setEditingVotes] = useState(false);
  const [votesValue, setVotesValue] = useState(String(tool.upvotes ?? 0));
  const votesInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!catDropOpen) { setCatSearch(""); return; }
    function handleClick(e: MouseEvent) {
      if (catDropRef.current && !catDropRef.current.contains(e.target as Node)) setCatDropOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [catDropOpen]);

  useEffect(() => {
    if (!pricingDropOpen) return;
    function handleClick(e: MouseEvent) {
      if (pricingDropRef.current && !pricingDropRef.current.contains(e.target as Node)) setPricingDropOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [pricingDropOpen]);

  useEffect(() => {
    if (!trialDropOpen) return;
    function handleClick(e: MouseEvent) {
      if (trialDropRef.current && !trialDropRef.current.contains(e.target as Node)) setTrialDropOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [trialDropOpen]);

  useEffect(() => {
    if (activeTagDrop === null) { setTagDropSearch(""); return; }
    function handleClick(e: MouseEvent) {
      if (tagDropRef.current && !tagDropRef.current.contains(e.target as Node)) setActiveTagDrop(null);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [activeTagDrop]);


  const changeTagsMutation = useMutation({
    mutationFn: async (newTags: string[]) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { specificCategories: newTags });
      if (!res.ok) throw new Error("Failed to update tags");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
    },
    onError: () => toast({ title: "Failed to update tags", variant: "destructive" }),
  });

  const inlineAddTag = (tagName: string) => {
    const current = tool.specificCategories ?? [];
    if (current.length >= 4) return;
    const trimmed = tagName.trim();
    if (!trimmed || current.includes(trimmed)) return;
    changeTagsMutation.mutate([...current, trimmed]);
    setActiveTagDrop(null);
    setTagDropSearch("");
  };

  const inlineReplaceTag = (oldTag: string, newTag: string) => {
    const current = tool.specificCategories ?? [];
    const trimmed = newTag.trim();
    if (!trimmed || (current.includes(trimmed) && trimmed !== oldTag)) return;
    changeTagsMutation.mutate(current.map((t) => t === oldTag ? trimmed : t));
    setActiveTagDrop(null);
    setTagDropSearch("");
  };

  const inlineRemoveTag = (tagName: string) => {
    const current = tool.specificCategories ?? [];
    changeTagsMutation.mutate(current.filter((t) => t !== tagName));
  };


  const changePricingMutation = useMutation({
    mutationFn: async (pricingType: string) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { pricingType });
      if (!res.ok) throw new Error("Failed to update pricing");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setPricingDropOpen(false);
    },
    onError: () => toast({ title: "Failed to change pricing type", variant: "destructive" }),
  });

  const changeTrialMutation = useMutation({
    mutationFn: async (hasFreeTrialOption: boolean) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { hasFreeTrialOption });
      if (!res.ok) throw new Error("Failed to update free trial");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setTrialDropOpen(false);
    },
    onError: () => toast({ title: "Failed to change free trial status", variant: "destructive" }),
  });

  const changePricingDetailsMutation = useMutation({
    mutationFn: async (pricingDetails: string) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { pricingDetails });
      if (!res.ok) throw new Error("Failed to update pricing details");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setEditingPricingDetails(false);
    },
    onError: () => toast({ title: "Failed to update pricing details", variant: "destructive" }),
  });

  const savePricingDetails = () => {
    const trimmed = pricingDetailsValue.trim();
    if (trimmed !== (tool.pricingDetails || "")) {
      changePricingDetailsMutation.mutate(trimmed);
    } else {
      setEditingPricingDetails(false);
    }
  };

  const changeVotesMutation = useMutation({
    mutationFn: async (upvotes: number) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { upvotes });
      if (!res.ok) throw new Error("Failed to update votes");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setEditingVotes(false);
    },
    onError: () => toast({ title: "Failed to update vote count", variant: "destructive" }),
  });

  const saveVotes = () => {
    const num = parseInt(votesValue) || 0;
    if (num !== (tool.upvotes ?? 0)) {
      changeVotesMutation.mutate(num);
    } else {
      setEditingVotes(false);
    }
  };

  const changeCategoryMutation = useMutation({
    mutationFn: async (categoryId: number | null) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { categoryId });
      if (!res.ok) throw new Error("Failed to update category");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setCatDropOpen(false);
      setCatSearch("");
    },
    onError: () => toast({ title: "Failed to change category", variant: "destructive" }),
  });

  const createAndAssignMutation = useMutation({
    mutationFn: async ({ name, slug }: { name: string; slug: string }) => {
      const createRes = await apiRequest("POST", "/api/admin/categories", { name, slug });
      if (!createRes.ok) { const e = await createRes.json(); throw new Error(e.error || "Failed to create"); }
      const newCat = await createRes.json();
      const assignRes = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { categoryId: newCat.id });
      if (!assignRes.ok) throw new Error("Created category but failed to assign");
      return assignRes.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      setCatDropOpen(false);
      setCatSearch("");
      toast({ title: "Category created and assigned" });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const dismissSuggestedCategoryMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, { suggestedCategory: null });
      if (!res.ok) throw new Error("Failed to dismiss suggestion");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "Category suggestion dismissed" });
    },
    onError: () => toast({ title: "Failed to dismiss suggestion", variant: "destructive" }),
  });

  const [editing, setEditing] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [editForm, setEditForm] = useState({
    name: tool.name,
    slug: tool.slug,
    tagline: tool.tagline,
    websiteUrl: tool.websiteUrl,
    pricingType: tool.pricingType,
    categoryId: tool.categoryId ?? null as number | null,
    specificCategories: (tool.specificCategories ?? []) as string[],
    upvotes: tool.upvotes ?? 0,
  });

  function addTag() {
    const val = tagInput.trim();
    if (val && !editForm.specificCategories.includes(val) && editForm.specificCategories.length < 4) {
      setEditForm((f) => ({ ...f, specificCategories: [...f.specificCategories, val] }));
    }
    setTagInput("");
  }

  function removeTag(tag: string) {
    setEditForm((f) => ({ ...f, specificCategories: f.specificCategories.filter((t) => t !== tag) }));
  }


  const editMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool.id}`, editForm);
      if (!res.ok) throw new Error("Failed to save");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      setEditing(false);
      toast({ title: "Tool updated" });
    },
    onError: () => toast({ title: "Failed to save tool", variant: "destructive" }),
  });

  const translateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/tools/${tool.id}/translate`);
      if (!res.ok) throw new Error("Translation failed");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "Translated", description: `Tool translated to ${data.locales?.join(", ") || "4 languages"}.` });
    },
    onError: () => {
      toast({ title: "Translation failed", description: "Could not translate this tool.", variant: "destructive" });
    },
  });
  const verifyMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/admin/tools/${tool.id}/verify`);
      if (!res.ok) throw new Error("Failed to toggle verified");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", tool.slug] });
      toast({ title: data.isVerified ? "Verified" : "Unverified", description: `${tool.name} marked as ${data.isVerified ? "verified" : "unverified"}.` });
    },
    onError: () => {
      toast({ title: "Failed", description: "Could not toggle verified status.", variant: "destructive" });
    },
  });
  const [makeMode, setMakeMode] = useState(false);
  const [makeContent, setMakeContent] = useState("");
  const [isMaking, setIsMaking] = useState(false);
  const [makeProgress, setMakeProgress] = useState<PipelineProgress | null>(null);
  const [faqMode, setFaqMode] = useState(false);
  const [faqText, setFaqText] = useState("");
  const [isGeneratingFaq, setIsGeneratingFaq] = useState(false);
  const [isSavingFaq, setIsSavingFaq] = useState(false);
  const [faqResult, setFaqResult] = useState<{ count: number } | null>(null);
  const faqDraftKey = `faqDraft:${tool.id}`;
  const [faqPreview, setFaqPreview] = useState<Array<{ q: string; a: string; video?: { url: string; title: string } | null }> | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(`faqDraft:${tool.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return null;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (faqPreview && faqPreview.length > 0) {
        window.sessionStorage.setItem(faqDraftKey, JSON.stringify(faqPreview));
      } else {
        window.sessionStorage.removeItem(faqDraftKey);
      }
    } catch {}
  }, [faqPreview, faqDraftKey]);
  const [faqRegenMode, setFaqRegenMode] = useState(false);
  const [faqEditingIndex, setFaqEditingIndex] = useState<number | null>(null);
  const [faqEditingText, setFaqEditingText] = useState("");
  const [isSavingFaqItem, setIsSavingFaqItem] = useState(false);
  const [faqRegeneratingIndex, setFaqRegeneratingIndex] = useState<number | null>(null);
  const existingFaq = useMemo(() => {
    if (!tool.faq) return null;
    try { return JSON.parse(tool.faq as string) as Array<{ q: string; a: string; video?: { url: string; title: string } | null }>; }
    catch { return null; }
  }, [tool.faq]);
  const [scheduleMode, setScheduleMode] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const publishMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/tools/${tool.id}/publish`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Published", description: `${tool.name} is now live.` });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    },
    onError: () => toast({ title: "Publish failed", variant: "destructive" }),
  });
  const unpublishMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/tools/${tool.id}/unpublish`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Unpublished", description: `${tool.name} moved to draft.` });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    },
    onError: () => toast({ title: "Unpublish failed", variant: "destructive" }),
  });
  const scheduleMutation = useMutation({
    mutationFn: async (publishAt: string) => {
      const res = await apiRequest("POST", `/api/admin/tools/${tool.id}/schedule`, { publishAt });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Scheduled", description: `${tool.name} scheduled for publishing.` });
      setScheduleMode(false);
      setScheduleDate("");
      setScheduleTime("");
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    },
    onError: (err: Error) => toast({ title: "Schedule failed", description: err.message, variant: "destructive" }),
  });
  const cancelScheduleMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/tools/${tool.id}/unpublish`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Schedule cancelled", description: `${tool.name} schedule removed.` });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    },
    onError: () => toast({ title: "Failed to cancel schedule", variant: "destructive" }),
  });
  const [localScreenshotUrl, setLocalScreenshotUrl] = useState<string | null>(tool.screenshotUrl ?? null);
  const pasteZoneRef = useRef<HTMLDivElement>(null);

  const handleDeleteScreenshot = async () => {
    setIsDeletingScreenshot(true);
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/screenshot`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setLocalScreenshotUrl(null);
      toast({ title: "Screenshot deleted", description: `${tool.name} screenshot removed.` });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete the screenshot.", variant: "destructive" });
    } finally {
      setIsDeletingScreenshot(false);
    }
  };

  useEffect(() => {
    if (pasteMode && pasteZoneRef.current) {
      pasteZoneRef.current.focus();
    }
  }, [pasteMode]);

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageItem = Array.from(items).find((item) => item.type.startsWith("image/"));
    if (!imageItem) {
      toast({ title: "No image found", description: "Copy an image first, then paste here.", variant: "destructive" });
      return;
    }

    const file = imageItem.getAsFile();
    if (!file) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("screenshot", file);

      const res = await fetch(`/api/admin/tools/${tool.id}/upload-screenshot`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw new Error(err.error || "Upload failed");
      }

      const data = await res.json();
      setLocalScreenshotUrl(data.screenshotUrl);
      setPasteMode(false);
      toast({ title: "Screenshot updated", description: `${tool.name} screenshot saved and optimized.` });
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    } catch (err) {
      toast({ title: "Upload failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleGenerateFaq = async () => {
    if (!faqText.trim()) {
      toast({ title: "No questions", description: "Paste at least one question.", variant: "destructive" });
      return;
    }
    setIsGeneratingFaq(true);
    setFaqPreview(null);
    setFaqResult(null);
    setFaqEditingIndex(null);
    setFaqEditingText("");
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/generate-faq/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: faqText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      setFaqPreview(data.faq);
    } catch (err) {
      toast({ title: "FAQ generation failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsGeneratingFaq(false);
    }
  };

  const handleSaveFaq = async () => {
    if (!faqPreview || faqPreview.length === 0) return;
    setIsSavingFaq(true);
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/faq`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faq: faqPreview }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      setFaqResult({ count: data.count });
      setFaqPreview(null);
      setFaqText("");
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "FAQ saved", description: `${data.count} question${data.count === 1 ? "" : "s"} saved.` });
    } catch (err) {
      toast({ title: "Save failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsSavingFaq(false);
    }
  };

  const handleRegenerateFaqItem = async (index: number) => {
    if (!faqPreview || !faqPreview[index]) return;
    const question = faqPreview[index].q;
    setFaqRegeneratingIndex(index);
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/generate-faq/single`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed");
      setFaqPreview((prev) => {
        if (!prev) return prev;
        const next = [...prev];
        next[index] = data.faq;
        return next;
      });
      toast({ title: "Answer re-generated" });
    } catch (err) {
      toast({ title: "Re-generation failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setFaqRegeneratingIndex(null);
    }
  };

  const handleDiscardFaq = () => {
    if (faqPreview && faqPreview.length > 0) {
      const ok = window.confirm(
        `Discard ${faqPreview.length} generated answer${faqPreview.length === 1 ? "" : "s"}? This cannot be undone.`
      );
      if (!ok) return;
    }
    setFaqPreview(null);
    setFaqEditingIndex(null);
    setFaqEditingText("");
  };

  const closeFaqModal = () => {
    if (isGeneratingFaq || isSavingFaq || isSavingFaqItem) return;
    setFaqMode(false);
    setFaqRegenMode(false);
    setFaqEditingIndex(null);
    setFaqEditingText("");
    if (!faqPreview || faqPreview.length === 0) {
      setFaqText("");
      setFaqResult(null);
    }
  };

  const handleClearFaq = async () => {
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/faq`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setFaqResult(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "FAQ cleared" });
    } catch {
      toast({ title: "Failed to clear FAQ", variant: "destructive" });
    }
  };

  const handleSaveFaqItem = async (index: number) => {
    if (!faqEditingText.trim()) return;
    setIsSavingFaqItem(true);
    try {
      const res = await fetch(`/api/admin/tools/${tool.id}/faq/${index}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ a: faqEditingText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      setFaqEditingIndex(null);
      setFaqEditingText("");
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "Answer updated", description: "Translations are updating in the background." });
    } catch (err) {
      toast({ title: "Save failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsSavingFaqItem(false);
    }
  };

  const handleMake = async () => {
    if (!makeContent.trim() || makeContent.trim().length < 50) {
      toast({ title: "Content too short", description: "Paste at least 50 characters of raw site content.", variant: "destructive" });
      return;
    }
    setIsMaking(true);
    setMakeProgress(null);
    try {
      const response = await fetch(`/api/admin/tools/${tool.id}/make`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawContent: makeContent.trim() }),
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(errData.error || `Server error ${response.status}`);
      }
      const reader = response.body?.getReader();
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
            if (event.type === "progress") setMakeProgress({ step: event.step, message: event.message });
            if (event.type === "result") {
              toast({ title: "Make complete", description: `${tool.name} regenerated from raw content.` });
              queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
            }
            if (event.type === "error") {
              toast({ title: "Make failed", description: event.message, variant: "destructive" });
            }
          } catch {}
        }
      }
    } catch (err) {
      toast({ title: "Make failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsMaking(false);
      setMakeMode(false);
      setMakeContent("");
      setMakeProgress(null);
    }
  };

  return (
    <div className="py-4 border-b border-border/40 last:border-0" data-testid={`tool-row-${tool.slug}`}>
      <div className="flex items-start justify-between gap-3">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
          className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20 flex-shrink-0 cursor-pointer accent-primary mt-1"
          data-testid={`checkbox-select-${tool.slug}`}
        />
        <div className="min-w-0 flex-1 space-y-2">
          {editing ? (
            <div className="space-y-2 pr-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground mb-1 block">Name</label>
                  <input className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} autoFocus data-testid={`input-edit-name-${tool.slug}`} />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground mb-1 block">Slug</label>
                  <input className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.slug} onChange={(e) => setEditForm((f) => ({ ...f, slug: e.target.value }))} data-testid={`input-edit-slug-${tool.slug}`} />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-1 block">Tagline</label>
                <input className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.tagline} onChange={(e) => setEditForm((f) => ({ ...f, tagline: e.target.value }))} data-testid={`input-edit-tagline-${tool.slug}`} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground mb-1 block">Website URL</label>
                  <input className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.websiteUrl} onChange={(e) => setEditForm((f) => ({ ...f, websiteUrl: e.target.value }))} data-testid={`input-edit-url-${tool.slug}`} />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground mb-1 block">Vote Count</label>
                  <input type="number" min="0" className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.upvotes} onChange={(e) => setEditForm((f) => ({ ...f, upvotes: parseInt(e.target.value) || 0 }))} data-testid={`input-edit-upvotes-${tool.slug}`} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground mb-1 block">Pricing</label>
                  <select className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.pricingType} onChange={(e) => setEditForm((f) => ({ ...f, pricingType: e.target.value }))} data-testid={`select-edit-pricing-${tool.slug}`}>
                    <option value="free">Free</option>
                    <option value="freemium">Freemium</option>
                    <option value="paid">Paid</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-1 block">Main Category</label>
                <select className="w-full text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" value={editForm.categoryId ?? ""} onChange={(e) => setEditForm((f) => ({ ...f, categoryId: e.target.value ? Number(e.target.value) : null }))} data-testid={`select-edit-cat-${tool.slug}`}>
                  <option value="">-- No category --</option>
                  {allCategories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-1 block">Tags (max 3)</label>
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {editForm.specificCategories.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 text-xs bg-muted border border-border rounded-full px-2 py-0.5">
                      {tag}
                      <button type="button" onClick={() => removeTag(tag)} className="text-muted-foreground hover:text-destructive ml-0.5" data-testid={`remove-tag-${tag}`}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
                {editForm.specificCategories.length < 3 && (
                  <div className="flex gap-1.5">
                    <input
                      className="flex-1 text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                      value={tagInput}
                      placeholder="Add tag..."
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
                      data-testid={`input-tag-${tool.slug}`}
                    />
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs px-2" onClick={addTag} disabled={!tagInput.trim()} data-testid={`button-add-tag-${tool.slug}`}>
                      <Plus className="w-3 h-3" />
                    </Button>
                  </div>
                )}
                {editForm.specificCategories.length >= 4 && (
                  <p className="text-[10px] text-muted-foreground">Maximum 4 tags reached</p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <Button size="sm" className="h-7 text-xs gap-1" onClick={() => editMutation.mutate()} disabled={editMutation.isPending || !editForm.name} data-testid={`button-save-edit-${tool.slug}`}>
                  {editMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
                </Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setEditing(false); setTagInput(""); setEditForm({ name: tool.name, slug: tool.slug, tagline: tool.tagline, websiteUrl: tool.websiteUrl, pricingType: tool.pricingType, categoryId: tool.categoryId ?? null, specificCategories: tool.specificCategories ?? [], upvotes: tool.upvotes ?? 0 }); }} data-testid={`button-cancel-edit-${tool.slug}`}>Cancel</Button>
              </div>
            </div>
          ) : (
          <>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => setEditing(true)} className="font-semibold text-sm hover:text-primary transition-colors text-left" data-testid={`button-edit-tool-${tool.slug}`}>{tool.name}</button>
            {editingVotes ? (
              <input
                ref={votesInputRef}
                type="number"
                min="0"
                className="w-20 text-xs border border-primary/50 rounded px-1.5 py-0.5 bg-background focus:outline-none focus:ring-1 focus:ring-primary flex-shrink-0"
                value={votesValue}
                onChange={(e) => setVotesValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveVotes();
                  if (e.key === "Escape") { setEditingVotes(false); setVotesValue(String(tool.upvotes ?? 0)); }
                }}
                onBlur={saveVotes}
                autoFocus
                data-testid={`input-inline-votes-${tool.slug}`}
              />
            ) : (
              <button
                onClick={() => { setVotesValue(String(tool.upvotes ?? 0)); setEditingVotes(true); }}
                className="inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                title="Click to edit vote count"
                data-testid={`button-inline-votes-${tool.slug}`}
              >
                <ArrowUpCircle className="w-3 h-3" /> {(tool.upvotes ?? 0).toLocaleString()}
              </button>
            )}
            {tool.status === "draft" && !tool.scheduledPublishAt && (
              <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30 flex-shrink-0" data-testid={`badge-draft-${tool.slug}`}>Draft</span>
            )}
            {faqPreview && faqPreview.length > 0 && (
              <button
                type="button"
                onClick={() => setFaqMode(true)}
                title="You have generated FAQ answers that haven't been saved yet. Click to review."
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 border border-violet-200 hover:bg-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/30 dark:hover:bg-violet-500/20 transition-colors flex-shrink-0"
                data-testid={`badge-unsaved-faq-${tool.slug}`}
              >
                <MessageSquarePlus className="w-2.5 h-2.5" />
                Unsaved FAQ draft ({faqPreview.length})
              </button>
            )}
            {tool.status === "draft" && tool.scheduledPublishAt && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30 flex-shrink-0" data-testid={`badge-scheduled-${tool.slug}`}>
                <Clock className="w-2.5 h-2.5" />
                {new Date(tool.scheduledPublishAt).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            {tool.siteBlocked && (
              <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-600 border border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/30 flex-shrink-0" data-testid={`badge-blocked-${tool.slug}`}>Site Blocked</span>
            )}
            {isThumIoUrl(tool.screenshotUrl) && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-600 border border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/30 flex-shrink-0" data-testid={`badge-thumio-${tool.slug}`}>
                <ImageOff className="w-2.5 h-2.5" /> thum.io
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <div className="relative flex-shrink-0" ref={pricingDropRef}>
              <button
                onClick={() => setPricingDropOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs border border-border rounded-full px-2 py-0.5 hover:bg-muted transition-colors"
                data-testid={`button-pricing-${tool.slug}`}
              >
                {tool.pricingType}
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
              {pricingDropOpen && (
                <div className="absolute left-0 top-full mt-1 w-40 rounded-xl border border-border bg-background shadow-lg z-50 overflow-hidden" data-testid={`pricing-dropdown-${tool.slug}`}>
                  <div className="py-1">
                    {["free", "freemium", "paid", "open-source", "unknown"].map((pt) => (
                      <button
                        key={pt}
                        className={`w-full text-left flex items-center gap-2 px-3 py-2 text-sm transition-colors ${tool.pricingType === pt ? "font-semibold bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                        onClick={() => changePricingMutation.mutate(pt)}
                        disabled={changePricingMutation.isPending}
                        data-testid={`pricing-option-${pt}`}
                      >
                        <span className="truncate flex-1">{pt}</span>
                        {tool.pricingType === pt && <Check className="w-3 h-3 flex-shrink-0 text-primary" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="relative flex-shrink-0" ref={trialDropRef}>
              <button
                onClick={() => setTrialDropOpen((v) => !v)}
                className={`inline-flex items-center gap-1 text-xs border rounded-full px-2 py-0.5 transition-colors ${
                  tool.hasFreeTrialOption
                    ? "border-emerald-300 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
                data-testid={`button-trial-${tool.slug}`}
              >
                {tool.hasFreeTrialOption ? "Free Trial" : "No trial"}
                <ChevronDown className="w-3 h-3" />
              </button>
              {trialDropOpen && (
                <div className="absolute left-0 top-full mt-1 w-40 rounded-xl border border-border bg-background shadow-lg z-50 overflow-hidden" data-testid={`trial-dropdown-${tool.slug}`}>
                  <div className="py-1">
                    <button
                      className={`w-full text-left flex items-center gap-2 px-3 py-2 text-sm transition-colors ${tool.hasFreeTrialOption ? "font-semibold bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                      onClick={() => changeTrialMutation.mutate(true)}
                      disabled={changeTrialMutation.isPending}
                      data-testid="trial-option-yes"
                    >
                      <span className="truncate flex-1">Free Trial</span>
                      {tool.hasFreeTrialOption && <Check className="w-3 h-3 flex-shrink-0 text-primary" />}
                    </button>
                    <button
                      className={`w-full text-left flex items-center gap-2 px-3 py-2 text-sm transition-colors ${!tool.hasFreeTrialOption ? "font-semibold bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                      onClick={() => changeTrialMutation.mutate(false)}
                      disabled={changeTrialMutation.isPending}
                      data-testid="trial-option-no"
                    >
                      <span className="truncate flex-1">No Free Trial</span>
                      {!tool.hasFreeTrialOption && <Check className="w-3 h-3 flex-shrink-0 text-primary" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <span className="text-border">|</span>
            <button
              onClick={() => verifyMutation.mutate()}
              disabled={verifyMutation.isPending}
              className="inline-flex items-center gap-1.5 text-xs"
              data-testid={`button-verify-${tool.slug}`}
              title={tool.isVerified ? "Verified — click to unverify" : "Unverified — click to verify"}
            >
              <span className={`relative inline-flex h-4 w-7 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${tool.isVerified ? "bg-green-500" : "bg-muted-foreground/30"} ${verifyMutation.isPending ? "opacity-50 cursor-wait" : "cursor-pointer"}`}>
                <span className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform duration-200 ${tool.isVerified ? "translate-x-3" : "translate-x-0"}`} />
              </span>
              <span className={`${tool.isVerified ? "text-green-600 dark:text-green-400" : "text-muted-foreground"}`}>
                {tool.isVerified ? "Verified" : "Unverified"}
              </span>
            </button>
            <span className="text-border">|</span>
            <div className="relative flex-shrink-0" ref={catDropRef}>
              <button
                onClick={() => setCatDropOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs border border-border rounded-full px-2 py-0.5 hover:bg-muted transition-colors"
                data-testid={`button-cat-${tool.slug}`}
              >
                {tool.category ? tool.category.name : <span className="text-muted-foreground italic">no category</span>}
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
              {catDropOpen && (() => {
                const filtered = allCategories.filter((c) => c.name.toLowerCase().includes(catSearch.toLowerCase()));
                const exactMatch = allCategories.some((c) => c.name.toLowerCase() === catSearch.trim().toLowerCase());
                const showCreate = catSearch.trim().length > 0 && !exactMatch;
                return (
                  <div className="absolute left-0 top-full mt-1 w-56 rounded-xl border border-border bg-background shadow-lg z-50 overflow-hidden" data-testid={`cat-dropdown-${tool.slug}`}>
                    <div className="p-2 border-b border-border/60">
                      <input
                        autoFocus
                        className="w-full text-sm px-2 py-1 rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="Search or create..."
                        value={catSearch}
                        onChange={(e) => setCatSearch(e.target.value)}
                        data-testid={`cat-search-${tool.slug}`}
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      {filtered.map((cat) => (
                        <button
                          key={cat.id}
                          className={`w-full text-left flex items-center gap-2 px-3 py-2 text-sm transition-colors ${tool.categoryId === cat.id ? "font-semibold bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                          onClick={() => changeCategoryMutation.mutate(cat.id)}
                          disabled={changeCategoryMutation.isPending}
                          data-testid={`cat-option-${cat.slug}`}
                        >
                          <span className="truncate flex-1">{cat.name}</span>
                          {tool.categoryId === cat.id && <Check className="w-3 h-3 flex-shrink-0 text-primary" />}
                        </button>
                      ))}
                      {filtered.length === 0 && !showCreate && (
                        <p className="px-3 py-2 text-xs text-muted-foreground">No categories found</p>
                      )}
                    </div>
                    {showCreate && (
                      <div className="border-t border-border/60 p-1">
                        <button
                          className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-primary hover:bg-primary/5 rounded-lg transition-colors"
                          onClick={() => createAndAssignMutation.mutate({ name: catSearch.trim(), slug: catSearch.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") })}
                          disabled={createAndAssignMutation.isPending}
                          data-testid={`cat-create-${tool.slug}`}
                        >
                          {createAndAssignMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                          Create "{catSearch.trim()}"
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {!editing && (tool.specificCategories ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-muted-foreground/50 font-medium uppercase tracking-wider w-12 flex-shrink-0">tags</span>
            {(tool.specificCategories ?? []).map((tag, tagIdx) => (
              <div key={tag} className="relative flex-shrink-0" ref={activeTagDrop === tagIdx ? tagDropRef : undefined}>
                <span className="inline-flex items-center gap-0.5 text-xs border border-border bg-muted/40 rounded-full px-2 py-0.5 text-foreground/80" data-testid={`inline-tag-${tool.slug}-${tag}`}>
                  <button type="button" onClick={() => setActiveTagDrop(activeTagDrop === tagIdx ? null : tagIdx)} className="inline-flex items-center gap-0.5 hover:text-foreground transition-colors" data-testid={`button-tag-edit-${tool.slug}-${tagIdx}`}>
                    {tag}
                    {(() => { const tc = allTags.find(t => t.name === tag)?.count; return tc != null ? <span className="text-xs text-muted-foreground/70 font-medium">{tc}</span> : null; })()}
                    {CANONICAL_TAGS.has(tag) && <span className="text-[8px] font-semibold leading-none bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 w-3 h-3 rounded flex items-center justify-center" title="Fixed tag">f</span>}
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => inlineRemoveTag(tag)} className="hover:text-destructive ml-0.5" disabled={changeTagsMutation.isPending} data-testid={`inline-remove-tag-${tool.slug}-${tag}`}><X className="w-2.5 h-2.5" /></button>
                </span>
                {activeTagDrop === tagIdx && (() => {
                  const currentTags = tool.specificCategories ?? [];
                  const filtered = allTags.filter((t) => t.name !== tag && !currentTags.includes(t.name) && t.name.toLowerCase().includes(tagDropSearch.toLowerCase()));
                  const exactMatch = allTags.some((t) => t.name.toLowerCase() === tagDropSearch.trim().toLowerCase());
                  const showCreate = tagDropSearch.trim().length > 0 && !exactMatch && !currentTags.includes(tagDropSearch.trim());
                  return (
                    <div className="absolute left-0 top-full mt-1 w-56 rounded-xl border border-border bg-background shadow-lg z-50 overflow-hidden" data-testid={`tag-dropdown-${tool.slug}-${tagIdx}`}>
                      <div className="p-2 border-b border-border/60">
                        <input
                          autoFocus
                          className="w-full text-sm px-2 py-1 rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder="Search or create..."
                          value={tagDropSearch}
                          onChange={(e) => setTagDropSearch(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" && tagDropSearch.trim()) { e.preventDefault(); inlineReplaceTag(tag, tagDropSearch.trim()); } }}
                          data-testid={`tag-search-${tool.slug}`}
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filtered.map((t) => (
                          <button
                            key={t.slug}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            onClick={() => inlineReplaceTag(tag, t.name)}
                            disabled={changeTagsMutation.isPending}
                            data-testid={`tag-option-${t.slug}`}
                          >
                            <span className="truncate flex-1">{t.name}</span>
                            {CANONICAL_TAGS.has(t.name) && <span className="text-[8px] font-semibold leading-none bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 w-3 h-3 rounded flex items-center justify-center flex-shrink-0" title="Fixed tag">f</span>}
                            <span className="text-[10px] text-muted-foreground/60">{t.count}</span>
                          </button>
                        ))}
                        {filtered.length === 0 && !showCreate && (
                          <p className="px-3 py-2 text-xs text-muted-foreground">No tags found</p>
                        )}
                      </div>
                      {showCreate && (
                        <div className="border-t border-border/60 p-1">
                          <button
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-primary hover:bg-primary/5 rounded-lg transition-colors"
                            onClick={() => inlineReplaceTag(tag, tagDropSearch.trim())}
                            disabled={changeTagsMutation.isPending}
                            data-testid={`tag-create-${tool.slug}`}
                          >
                            {changeTagsMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                            Create "{tagDropSearch.trim()}"
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))}
            {(tool.specificCategories ?? []).length < 3 && (
              <div className="relative flex-shrink-0" ref={activeTagDrop === -1 ? tagDropRef : undefined}>
                <button
                  onClick={() => setActiveTagDrop(activeTagDrop === -1 ? null : -1)}
                  className="inline-flex items-center gap-0.5 text-xs border border-dashed border-border rounded-full px-2 py-0.5 text-muted-foreground hover:bg-muted transition-colors"
                  data-testid={`button-add-inline-tag-${tool.slug}`}
                >
                  <Plus className="w-3 h-3" /> Tag
                </button>
                {activeTagDrop === -1 && (() => {
                  const currentTags = tool.specificCategories ?? [];
                  const filtered = allTags.filter((t) => !currentTags.includes(t.name) && t.name.toLowerCase().includes(tagDropSearch.toLowerCase()));
                  const exactMatch = allTags.some((t) => t.name.toLowerCase() === tagDropSearch.trim().toLowerCase());
                  const showCreate = tagDropSearch.trim().length > 0 && !exactMatch && !currentTags.includes(tagDropSearch.trim());
                  return (
                    <div className="absolute left-0 top-full mt-1 w-56 rounded-xl border border-border bg-background shadow-lg z-50 overflow-hidden" data-testid={`tag-dropdown-add-${tool.slug}`}>
                      <div className="p-2 border-b border-border/60">
                        <input
                          autoFocus
                          className="w-full text-sm px-2 py-1 rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder="Search or create..."
                          value={tagDropSearch}
                          onChange={(e) => setTagDropSearch(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" && tagDropSearch.trim()) { e.preventDefault(); inlineAddTag(tagDropSearch.trim()); } }}
                          data-testid={`tag-search-add-${tool.slug}`}
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filtered.map((t) => (
                          <button
                            key={t.slug}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            onClick={() => inlineAddTag(t.name)}
                            disabled={changeTagsMutation.isPending}
                            data-testid={`tag-option-add-${t.slug}`}
                          >
                            <span className="truncate flex-1">{t.name}</span>
                            {CANONICAL_TAGS.has(t.name) && <span className="text-[8px] font-semibold leading-none bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 w-3 h-3 rounded flex items-center justify-center flex-shrink-0" title="Fixed tag">f</span>}
                            <span className="text-[10px] text-muted-foreground/60">{t.count}</span>
                          </button>
                        ))}
                        {filtered.length === 0 && !showCreate && (
                          <p className="px-3 py-2 text-xs text-muted-foreground">No tags found</p>
                        )}
                      </div>
                      {showCreate && (
                        <div className="border-t border-border/60 p-1">
                          <button
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-primary hover:bg-primary/5 rounded-lg transition-colors"
                            onClick={() => inlineAddTag(tagDropSearch.trim())}
                            disabled={changeTagsMutation.isPending}
                            data-testid={`tag-create-add-${tool.slug}`}
                          >
                            {changeTagsMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                            Create "{tagDropSearch.trim()}"
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
          )}
          </>
          )}
          {!editing && tool.suggestedCategory && (
            <div className="flex items-center gap-2 mt-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800" data-testid={`suggested-cat-alert-${tool.slug}`}>
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span className="text-xs text-amber-800 dark:text-amber-300 flex-1">
                AI suggested new category: <strong>{tool.suggestedCategory}</strong>
              </span>
              <button
                onClick={() => dismissSuggestedCategoryMutation.mutate()}
                disabled={dismissSuggestedCategoryMutation.isPending}
                className="text-xs text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200 transition-colors"
                data-testid={`button-dismiss-suggested-cat-${tool.slug}`}
              >
                {dismissSuggestedCategoryMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
              </button>
            </div>
          )}
          {!editing && (
            <div className="border-l-2 border-border/30 pl-3 space-y-0.5">
              <p className="text-xs text-muted-foreground/70 truncate" data-testid={`text-tagline-${tool.slug}`}>{tool.tagline}</p>
              {tool.description && (
                <p className="text-[11px] text-muted-foreground/50 truncate max-w-2xl" data-testid={`text-description-${tool.slug}`}>{tool.description}</p>
              )}
              <div className="flex items-center gap-2">
                {editingPricingDetails ? (
                  <input
                    ref={pricingDetailsRef}
                    autoFocus
                    className="text-xs px-1.5 py-0.5 rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary w-56"
                    placeholder="e.g. From $30/month, Free plan available"
                    value={pricingDetailsValue}
                    onChange={(e) => setPricingDetailsValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") savePricingDetails();
                      if (e.key === "Escape") { setEditingPricingDetails(false); setPricingDetailsValue(tool.pricingDetails || ""); }
                    }}
                    onBlur={savePricingDetails}
                    data-testid={`input-pricing-details-${tool.slug}`}
                  />
                ) : (
                  <button
                    onClick={() => { setPricingDetailsValue(tool.pricingDetails || ""); setEditingPricingDetails(true); }}
                    className="text-[11px] text-muted-foreground/50 hover:text-foreground transition-colors italic truncate max-w-xs"
                    title="Click to edit pricing details"
                    data-testid={`button-pricing-details-${tool.slug}`}
                  >
                    {tool.pricingDetails || "Add pricing details..."}
                  </button>
                )}
                {tokenUsage && (
                  <span className="text-[10px] text-muted-foreground/40" data-testid={`token-usage-${tool.slug}`}>
                    {tokenUsage.totalTokens.toLocaleString()} tok · ~${tokenUsage.estimatedCostUsd.toFixed(4)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {tool.status === "draft" && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-500/10"
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
                title="Publish now"
                data-testid={`button-publish-${tool.slug}`}
              >
                {publishMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </Button>
              {!tool.scheduledPublishAt ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                  onClick={() => setScheduleMode((v) => !v)}
                  title="Schedule publishing"
                  data-testid={`button-schedule-${tool.slug}`}
                >
                  <Clock className="w-3.5 h-3.5" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                  onClick={() => cancelScheduleMutation.mutate()}
                  disabled={cancelScheduleMutation.isPending}
                  title="Cancel scheduled publish"
                  data-testid={`button-cancel-schedule-${tool.slug}`}
                >
                  {cancelScheduleMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                </Button>
              )}
            </>
          )}
          {tool.status === "launched" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10"
              onClick={() => unpublishMutation.mutate()}
              disabled={unpublishMutation.isPending}
              title="Move to draft"
              data-testid={`button-unpublish-${tool.slug}`}
            >
              {unpublishMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={`h-7 w-7 p-0 ${!localScreenshotUrl ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => setPasteMode((v) => !v)}
            title={localScreenshotUrl ? "Replace screenshot" : "Screenshot missing -- click to paste"}
            data-testid={`button-paste-screenshot-${tool.slug}`}
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </Button>
          {localScreenshotUrl && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
              onClick={handleDeleteScreenshot}
              disabled={isDeletingScreenshot}
              title="Delete screenshot"
              data-testid={`button-delete-screenshot-${tool.slug}`}
            >
              {isDeletingScreenshot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageOff className="w-3.5 h-3.5" />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={`h-7 w-7 p-0 ${tool.translations ? "text-green-500 hover:text-green-600" : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => translateMutation.mutate()}
            disabled={translateMutation.isPending}
            title={tool.translations ? "Translated -- click to re-translate" : "Translate to ES / DE / FR / PT-BR"}
            data-testid={`button-translate-${tool.slug}`}
          >
            {translateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
          </Button>
          <a href={`/tools/${tool.slug}`} target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" data-testid={`button-view-tool-${tool.slug}`}>
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </a>
          {tool.siteBlocked && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-orange-500 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-500/10"
              onClick={() => setMakeMode((v) => !v)}
              disabled={isMaking}
              title="Make from raw content (site blocked)"
              data-testid={`button-make-${tool.slug}`}
            >
              {isMaking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Hammer className="w-3.5 h-3.5" />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={`h-7 w-7 p-0 ${tool.faq ? "text-violet-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-500/10" : "text-muted-foreground hover:text-violet-500 hover:bg-violet-50 dark:hover:bg-violet-500/10"}`}
            onClick={() => { setFaqMode((v) => !v); setFaqResult(null); }}
            title={tool.faq ? "FAQ exists — click to regenerate" : "Generate FAQ from your questions"}
            data-testid={`button-faq-${tool.slug}`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
            onClick={onRegenerate}
            disabled={isRegenerating || isDeleting}
            title="Regenerate tool data"
            data-testid={`button-regenerate-${tool.slug}`}
          >
            {isRegenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
            onClick={onDelete}
            disabled={isDeleting}
            data-testid={`button-delete-${tool.slug}`}
          >
            {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </div>

      {isRegenerating && regenStep && (
        <div className="mt-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2">
          <PipelineProgressBar currentStep={regenStep} />
        </div>
      )}

      {pasteMode && (
        <div
          ref={pasteZoneRef}
          tabIndex={0}
          onPaste={handlePaste}
          className="mt-2 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 p-4 text-center cursor-pointer focus:outline-none focus:border-primary transition-colors"
          data-testid={`paste-zone-${tool.slug}`}
        >
          {isUploading ? (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Optimizing and saving...
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium">Press Ctrl+V to paste your screenshot</p>
              <p className="text-xs text-muted-foreground">Image will be resized and optimized automatically</p>
              <button
                onClick={() => setPasteMode(false)}
                className="text-xs text-muted-foreground underline mt-1"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {faqMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          data-testid={`faq-modal-backdrop-${tool.slug}`}
          onClick={(e) => { if (e.target === e.currentTarget) closeFaqModal(); }}
        >
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div
            className={`relative z-10 w-full ${(faqPreview || existingFaq) ? "max-w-2xl" : "max-w-lg"} rounded-xl border border-border bg-background shadow-xl p-5 space-y-4 transition-all duration-200`}
            data-testid={`faq-zone-${tool.slug}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-violet-500" />
                <div>
                  <p className="text-sm font-semibold">{faqPreview ? "Review FAQ Answers" : existingFaq && !faqRegenMode ? "Edit FAQ Answers" : "Generate FAQ Answers"}</p>
                  <p className="text-xs text-muted-foreground">{tool.name}</p>
                </div>
              </div>
              <button
                onClick={closeFaqModal}
                className="text-muted-foreground hover:text-foreground transition-colors"
                data-testid={`button-close-faq-modal-${tool.slug}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {faqResult ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 py-2 px-3 rounded-lg bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/30">
                  <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                  <span className="text-sm text-green-700 dark:text-green-400">
                    Done — {faqResult.count} question{faqResult.count === 1 ? "" : "s"} answered and saved.
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">Translations are being updated in the background.</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full h-8 text-sm"
                  onClick={() => { setFaqMode(false); setFaqResult(null); }}
                >
                  Close
                </Button>
              </div>
            ) : faqPreview ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Review the generated answers below. Click Edit on any answer to tweak it before saving. Accept to save all, or discard to go back and re-generate.
                </p>
                <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-border/60 divide-y divide-border/60">
                  {faqPreview.map((item, i) => {
                    const isEditing = faqEditingIndex === i;
                    const isRegenerating = faqRegeneratingIndex === i;
                    const anyRegenerating = faqRegeneratingIndex !== null;
                    const anyEditing = faqEditingIndex !== null;
                    const isMarkdown = !isEditing && (/^#{1,3}\s/m.test(item.a) || /^\d+\.\s/m.test(item.a) || /^[-*]\s/m.test(item.a));
                    return (
                      <div key={i} className="px-4 py-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-foreground leading-snug">{item.q}</p>
                          {!isEditing && (
                            <div className="flex-shrink-0 flex items-center gap-3 mt-0.5">
                              <button
                                type="button"
                                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-violet-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                onClick={() => handleRegenerateFaqItem(i)}
                                disabled={anyRegenerating || anyEditing || isSavingFaq}
                                title="Re-generate this answer"
                                data-testid={`button-regenerate-faq-preview-${tool.slug}-${i}`}
                              >
                                {isRegenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                                {isRegenerating ? "Re-generating…" : "Re-generate"}
                              </button>
                              <button
                                type="button"
                                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-violet-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                onClick={() => { setFaqEditingIndex(i); setFaqEditingText(item.a); }}
                                disabled={isSavingFaq || anyRegenerating}
                                data-testid={`button-edit-preview-faq-${tool.slug}-${i}`}
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                            </div>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              className="w-full text-sm border border-violet-400 rounded-md px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-violet-400 resize-none font-mono"
                              rows={8}
                              autoFocus
                              value={faqEditingText}
                              onChange={(e) => setFaqEditingText(e.target.value)}
                              data-testid={`textarea-edit-preview-faq-${tool.slug}-${i}`}
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                className="h-7 bg-violet-600 hover:bg-violet-700 text-white text-xs gap-1"
                                onClick={() => {
                                  if (!faqEditingText.trim()) return;
                                  setFaqPreview(prev => prev ? prev.map((it, idx) => idx === i ? { ...it, a: faqEditingText.trim() } : it) : prev);
                                  setFaqEditingIndex(null);
                                  setFaqEditingText("");
                                }}
                                disabled={!faqEditingText.trim()}
                                data-testid={`button-save-preview-faq-${tool.slug}-${i}`}
                              >
                                <Check className="w-3 h-3" />
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => { setFaqEditingIndex(null); setFaqEditingText(""); }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="pl-0">
                            {isMarkdown
                              ? <div>{renderFaqPreviewMarkdown(item.a)}</div>
                              : <p className="text-sm text-muted-foreground leading-relaxed">{item.a}</p>
                            }
                            {item.video && <FaqYoutubeCard video={item.video} />}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="flex-1 h-8 bg-violet-600 hover:bg-violet-700 text-white text-sm gap-1.5"
                    onClick={handleSaveFaq}
                    disabled={isSavingFaq || faqEditingIndex !== null}
                    data-testid={`button-save-faq-${tool.slug}`}
                  >
                    {isSavingFaq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {isSavingFaq ? "Saving…" : `Accept & Save ${faqPreview.length} Answer${faqPreview.length === 1 ? "" : "s"}`}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-sm"
                    onClick={handleDiscardFaq}
                    disabled={isSavingFaq}
                    data-testid={`button-discard-faq-${tool.slug}`}
                  >
                    Discard
                  </Button>
                </div>
              </>
            ) : existingFaq && !faqRegenMode ? (
              <>
                <p className="text-xs text-muted-foreground">Click Edit on any answer to update it individually. Only that item is rewritten and re-translated.</p>
                <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-border/60 divide-y divide-border/60">
                  {existingFaq.map((item, i) => {
                    const isEditing = faqEditingIndex === i;
                    const isMarkdown = !isEditing && (/^#{1,3}\s/m.test(item.a) || /^\d+\.\s/m.test(item.a) || /^[-*]\s/m.test(item.a));
                    return (
                      <div key={i} className="px-4 py-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-foreground leading-snug">{item.q}</p>
                          {!isEditing && (
                            <button
                              className="flex-shrink-0 flex items-center gap-1 text-xs text-muted-foreground hover:text-violet-500 transition-colors mt-0.5"
                              onClick={() => { setFaqEditingIndex(i); setFaqEditingText(item.a); }}
                              disabled={isSavingFaqItem}
                              data-testid={`button-edit-faq-item-${tool.slug}-${i}`}
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              className="w-full text-sm border border-violet-400 rounded-md px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-violet-400 resize-none"
                              rows={6}
                              autoFocus
                              value={faqEditingText}
                              onChange={(e) => setFaqEditingText(e.target.value)}
                              disabled={isSavingFaqItem}
                              data-testid={`textarea-edit-faq-item-${tool.slug}-${i}`}
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                className="h-7 bg-violet-600 hover:bg-violet-700 text-white text-xs gap-1"
                                onClick={() => handleSaveFaqItem(i)}
                                disabled={isSavingFaqItem || !faqEditingText.trim()}
                                data-testid={`button-save-faq-item-${tool.slug}-${i}`}
                              >
                                {isSavingFaqItem ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                {isSavingFaqItem ? "Saving…" : "Save"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => { setFaqEditingIndex(null); setFaqEditingText(""); }}
                                disabled={isSavingFaqItem}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="pl-0">
                            {isMarkdown
                              ? <div>{renderFaqPreviewMarkdown(item.a)}</div>
                              : <p className="text-sm text-muted-foreground leading-relaxed">{item.a}</p>
                            }
                            {item.video && <FaqYoutubeCard video={item.video} />}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => { setFaqRegenMode(true); setFaqEditingIndex(null); setFaqEditingText(""); }}
                    disabled={isSavingFaqItem}
                    data-testid={`button-regen-faq-${tool.slug}`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate All
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                    onClick={handleClearFaq}
                    disabled={isSavingFaqItem}
                    data-testid={`button-clear-faq-${tool.slug}`}
                  >
                    Clear FAQ
                  </Button>
                </div>
              </>
            ) : (
              <>
                {existingFaq && faqRegenMode && (
                  <button
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => { setFaqRegenMode(false); setFaqText(""); }}
                  >
                    <ChevronDown className="w-3 h-3 rotate-90" />
                    Back to existing FAQ
                  </button>
                )}
                <p className="text-xs text-muted-foreground">Paste questions from Ahrefs, SEMrush, or any keyword tool — one per line. Numbers, bullets, and dashes are stripped automatically.</p>
                <textarea
                  className="w-full text-sm border border-border rounded-md px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-violet-400 resize-none"
                  rows={7}
                  autoFocus
                  placeholder={"Paste your questions here, one per line\n\nHow does Notion AI compare to ChatGPT?\nIs Notion AI free to use?\nDoes Notion AI support multiple languages?"}
                  value={faqText}
                  onChange={(e) => setFaqText(e.target.value)}
                  disabled={isGeneratingFaq}
                  data-testid={`textarea-faq-${tool.slug}`}
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="flex-1 h-8 bg-violet-600 hover:bg-violet-700 text-white text-sm gap-1.5"
                    onClick={handleGenerateFaq}
                    disabled={isGeneratingFaq || !faqText.trim()}
                    data-testid={`button-generate-faq-${tool.slug}`}
                  >
                    {isGeneratingFaq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquarePlus className="w-3.5 h-3.5" />}
                    {isGeneratingFaq ? "Generating answers…" : "Generate Answers"}
                  </Button>
                  {tool.faq && !isGeneratingFaq && !existingFaq && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                      onClick={handleClearFaq}
                      data-testid={`button-clear-faq-${tool.slug}`}
                    >
                      Clear FAQ
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {scheduleMode && (
        <div className="mt-2 rounded-lg border border-blue-300 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-500/5 p-3 space-y-2" data-testid={`schedule-zone-${tool.slug}`}>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-500" />
            <span className="text-sm font-medium">Schedule Publishing</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              className="text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-blue-400"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
              data-testid={`schedule-date-${tool.slug}`}
            />
            <input
              type="time"
              className="text-sm border border-border rounded-md px-2 py-1 bg-background focus:outline-none focus:ring-1 focus:ring-blue-400"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              data-testid={`schedule-time-${tool.slug}`}
            />
            <Button
              size="sm"
              className="h-7 bg-blue-500 hover:bg-blue-600 text-white"
              onClick={() => {
                if (!scheduleDate || !scheduleTime) {
                  toast({ title: "Select date and time", variant: "destructive" });
                  return;
                }
                scheduleMutation.mutate(new Date(`${scheduleDate}T${scheduleTime}`).toISOString());
              }}
              disabled={scheduleMutation.isPending || !scheduleDate || !scheduleTime}
              data-testid={`button-schedule-confirm-${tool.slug}`}
            >
              {scheduleMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Clock className="w-3 h-3 mr-1" />}
              Schedule
            </Button>
            <button
              onClick={() => { setScheduleMode(false); setScheduleDate(""); setScheduleTime(""); }}
              className="text-xs text-muted-foreground underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {makeMode && (
        <div className="mt-2 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/5 p-3 space-y-2" data-testid={`make-zone-${tool.slug}`}>
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-orange-500" />
            <span className="text-sm font-medium">Make from raw content</span>
          </div>
          <p className="text-xs text-muted-foreground">Paste the raw text content from the website below. This will be processed through the AI pipeline to generate tool data.</p>
          <textarea
            className="w-full min-h-[120px] text-sm border border-border rounded-md px-3 py-2 bg-background focus:outline-none focus:ring-1 focus:ring-orange-400 resize-y font-mono"
            placeholder="Paste raw website content here (minimum 50 characters)..."
            value={makeContent}
            onChange={(e) => setMakeContent(e.target.value)}
            disabled={isMaking}
            data-testid={`make-textarea-${tool.slug}`}
          />
          {makeProgress && (
            <div className="flex items-center gap-2 text-xs text-orange-600 dark:text-orange-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{makeProgress.message}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-7 bg-orange-500 hover:bg-orange-600 text-white"
              onClick={handleMake}
              disabled={isMaking || makeContent.trim().length < 50}
              data-testid={`button-make-process-${tool.slug}`}
            >
              {isMaking ? <><Loader2 className="w-3 h-3 animate-spin mr-1" /> Processing...</> : <><Zap className="w-3 h-3 mr-1" /> Process</>}
            </Button>
            <button
              onClick={() => { setMakeMode(false); setMakeContent(""); }}
              className="text-xs text-muted-foreground underline"
              disabled={isMaking}
            >
              Cancel
            </button>
            <span className="text-[10px] text-muted-foreground ml-auto">{makeContent.length} chars</span>
          </div>
        </div>
      )}

    </div>
  );
}

export default function AdminToolsPage() {
  const { toast } = useToast();
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [singleDomain, setSingleDomain] = useState("");
  const [bulkDomains, setBulkDomains] = useState("");
  const [generatedTools, setGeneratedTools] = useState<GeneratedToolData[]>([]);
  const [lastGenerationUsage, setLastGenerationUsage] = useState<TokenUsage | null>(null);
  const [generationTokenMap, setGenerationTokenMap] = useState<Record<string, TokenUsage>>({});
  const [savingSlug, setSavingSlug] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);
  const [regenStep, setRegenStep] = useState<PipelineStep | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);
  const [pipelineStep, setPipelineStep] = useState<PipelineStep | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showMissingOnly, setShowMissingOnly] = useState(false);
  const [showBlockedOnly, setShowBlockedOnly] = useState(false);
  const [verifiedFilter, setVerifiedFilter] = useState<"all" | "verified" | "unverified">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isBulkActing, setIsBulkActing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [bulkRegenProgress, setBulkRegenProgress] = useState<{ done: number; total: number } | null>(null);
  const [showBulkSchedule, setShowBulkSchedule] = useState(false);
  const [bulkScheduleDate, setBulkScheduleDate] = useState("");

  const { data: tools, isLoading: toolsLoading } = useQuery<ToolWithCategory[]>({
    queryKey: ["/api/tools", "admin"],
    queryFn: async () => {
      const res = await fetch("/api/tools?includeDrafts=true");
      if (!res.ok) throw new Error("Failed to fetch tools");
      return res.json();
    },
  });

  const { data: categories } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: allTags } = useQuery<{ name: string; slug: string; count: number }[]>({
    queryKey: ["/api/tags"],
  });


  const handleSingleGenerate = async () => {
    if (!singleDomain.trim() || isGenerating) return;
    setIsGenerating(true);
    setPipelineStep("scraping");

    try {
      const res = await fetch("/api/admin/generate-tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: singleDomain.trim() }),
      });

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
            if (event.type === "progress") {
              setPipelineStep(event.step);
            } else if (event.type === "result" && event.data) {
              if (event.data.tokenUsage) {
                setLastGenerationUsage(event.data.tokenUsage);
                setGenerationTokenMap((prev) => ({ ...prev, [event.data.slug]: event.data.tokenUsage }));
              }
              setSingleDomain("");
              try {
                const saveRes = await apiRequest("POST", "/api/admin/tools", event.data);
                const saveResult = await saveRes.json();
                queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
                queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
                toast({ title: saveResult._updated ? "Tool updated" : "Tool saved", description: `${event.data.name} is now live.` });
              } catch (saveErr: unknown) {
                const errMsg = saveErr instanceof Error ? saveErr.message : "Unknown error";
                toast({ title: "Auto-save failed", description: errMsg, variant: "destructive" });
                setGeneratedTools((prev) => [...prev, event.data]);
              }
            } else if (event.type === "error") {
              toast({ title: "Generation failed", description: event.message, variant: "destructive" });
            }
          } catch {}
        }
      }
    } catch (error) {
      toast({ title: "Generation failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsGenerating(false);
      setPipelineStep(null);
    }
  };

  const handleBulkGenerate = async () => {
    const domains = bulkDomains
      .split("\n")
      .map((d) => d.trim())
      .filter((d) => d.length > 0);
    if (domains.length === 0 || isGenerating) return;

    setIsGenerating(true);
    setBulkProgress({ current: 0, total: domains.length });

    try {
      const res = await fetch("/api/admin/generate-tools-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domains }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error || `Server error ${res.status}`);
      }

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
            if (event.type === "progress" && event.result && !event.error) {
              const tool = event.result;
              setBulkProgress((prev) => prev ? { ...prev, current: prev.current + 1 } : null);
              apiRequest("POST", "/api/admin/tools", tool)
                .then(() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
                })
                .catch((err: Error) => {
                  if (!err.message.startsWith("409")) {
                    setGeneratedTools((prev) => [...prev, tool]);
                  }
                });
            } else if (event.type === "progress" && event.error) {
              setBulkProgress((prev) => prev ? { ...prev, current: prev.current + 1 } : null);
            }
          } catch {}
        }
      }

      setBulkDomains("");
      toast({ title: "Bulk generation complete", description: "All tools saved automatically." });
    } catch (error) {
      toast({ title: "Bulk generation failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsGenerating(false);
      setBulkProgress(null);
    }
  };


  const saveMutation = useMutation({
    mutationFn: async (toolData: GeneratedToolData) => {
      setSavingSlug(toolData.slug);
      const cleanData = { ...toolData };
      if (isThumIoUrl(cleanData.screenshotUrl)) {
        cleanData.screenshotUrl = null;
      }
      const res = await apiRequest("POST", "/api/admin/tools", cleanData);
      return res.json();
    },
    onSuccess: (data, toolData) => {
      setGeneratedTools((prev) => prev.filter((t) => t.slug !== toolData.slug));
      setSavingSlug(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: data._updated ? "Tool updated" : "Tool saved", description: `${toolData.name} is now live.` });
    },
    onError: (error: Error) => {
      setSavingSlug(null);
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    },
  });

  const handleRegenerate = async (toolId: number, silent = false): Promise<boolean> => {
    setRegeneratingId(toolId);
    setRegenStep("scraping");
    try {
      const response = await fetch(`/api/admin/tools/${toolId}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: "Regeneration failed" }));
        throw new Error(errData.error || `Server error ${response.status}`);
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response stream");
      const decoder = new TextDecoder();
      let buffer = "";
      let gotResult = false;
      let success = false;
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
            if (event.type === "progress" && event.step) {
              setRegenStep(event.step as PipelineStep);
            } else if (event.type === "result") {
              gotResult = true;
              success = true;
              queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
              queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
              if (!silent) {
                toast({ title: "Tool regenerated", description: "Data has been refreshed with current pipeline." });
              }
            } else if (event.type === "error") {
              gotResult = true;
              success = false;
              if (!silent) {
                toast({ title: "Regeneration failed", description: event.message, variant: "destructive" });
              }
            }
          } catch {}
        }
      }
      if (!gotResult) {
        if (!silent) {
          toast({ title: "Regeneration ended unexpectedly", description: "The process finished without a result.", variant: "destructive" });
        }
        return false;
      }
      return success;
    } catch (err: any) {
      if (!silent) {
        toast({ title: "Regeneration failed", description: err.message, variant: "destructive" });
      }
      return false;
    } finally {
      setRegeneratingId(null);
      setRegenStep(null);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      setDeletingId(id);
      await apiRequest("DELETE", `/api/admin/tools/${id}`);
    },
    onSuccess: () => {
      setDeletingId(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
      toast({ title: "Tool deleted" });
    },
    onError: (error: Error) => {
      setDeletingId(null);
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    },
  });

  const visibleTools = tools ? tools.filter((t) => {
    if (showMissingOnly && t.screenshotUrl) return false;
    if (showBlockedOnly && !t.siteBlocked) return false;
    if (verifiedFilter === "verified" && !t.isVerified) return false;
    if (verifiedFilter === "unverified" && t.isVerified) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inName = t.name?.toLowerCase().includes(q);
      const inTagline = t.tagline?.toLowerCase().includes(q);
      const inDomain = t.websiteUrl?.toLowerCase().includes(q);
      const inTags = Array.isArray(t.specificCategories) && t.specificCategories.some((tag) => tag.toLowerCase().includes(q));
      if (!inName && !inTagline && !inDomain && !inTags) return false;
    }
    return true;
  }) : [];
  const allVisibleSelected = visibleTools.length > 0 && visibleTools.every((t) => selectedIds.has(t.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleTools.map((t) => t.id)));
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkPublish = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkActing(true);
    try {
      await apiRequest("POST", "/api/admin/tools/bulk-publish", { ids: [...selectedIds] });
      toast({ title: "Published", description: `${selectedIds.size} tool(s) published.` });
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    } catch {
      toast({ title: "Bulk publish failed", variant: "destructive" });
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkDraft = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkActing(true);
    try {
      await apiRequest("POST", "/api/admin/tools/bulk-unpublish", { ids: [...selectedIds] });
      toast({ title: "Moved to draft", description: `${selectedIds.size} tool(s) moved to draft.` });
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    } catch {
      toast({ title: "Bulk draft failed", variant: "destructive" });
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkActing(true);
    try {
      await apiRequest("POST", "/api/admin/tools/bulk-delete", { ids: [...selectedIds] });
      toast({ title: "Deleted", description: `${selectedIds.size} tool(s) deleted.` });
      setSelectedIds(new Set());
      setShowDeleteConfirm(false);
      queryClient.invalidateQueries();
    } catch {
      toast({ title: "Bulk delete failed", variant: "destructive" });
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkRegenerate = async () => {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    const toolNames = ids.map(id => {
      const t = tools?.find(tool => tool.id === id);
      return t?.name || `#${id}`;
    });
    setIsBulkActing(true);
    setBulkRegenProgress({ done: 0, total: ids.length });
    const succeeded: string[] = [];
    const failed: string[] = [];
    try {
      for (let i = 0; i < ids.length; i++) {
        setBulkRegenProgress({ done: i, total: ids.length });
        const ok = await handleRegenerate(ids[i], true);
        if (ok) {
          succeeded.push(toolNames[i]);
        } else {
          failed.push(toolNames[i]);
        }
        setBulkRegenProgress({ done: i + 1, total: ids.length });
        const BULK_REGEN_DELAY_MS = 3000;
        if (i < ids.length - 1) {
          await new Promise(r => setTimeout(r, BULK_REGEN_DELAY_MS));
        }
      }
    } finally {
      setBulkRegenProgress(null);
      setSelectedIds(new Set());
      setIsBulkActing(false);
    }
    queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
    queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    if (failed.length === 0) {
      toast({ title: "Regeneration complete", description: `All ${succeeded.length} tool(s) regenerated successfully.` });
    } else {
      toast({
        title: "Regeneration complete",
        description: `${succeeded.length} succeeded, ${failed.length} failed: ${failed.join(", ")}`,
        variant: failed.length > succeeded.length ? "destructive" : "default",
      });
    }
  };

  const handleBulkSchedule = async () => {
    if (selectedIds.size === 0 || !bulkScheduleDate) return;
    setIsBulkActing(true);
    try {
      await apiRequest("POST", "/api/admin/tools/bulk-schedule", { ids: [...selectedIds], publishAt: new Date(bulkScheduleDate).toISOString() });
      toast({ title: "Scheduled", description: `${selectedIds.size} tool(s) scheduled for publishing.` });
      setSelectedIds(new Set());
      setShowBulkSchedule(false);
      setBulkScheduleDate("");
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", "admin"] });
    } catch {
      toast({ title: "Bulk schedule failed", variant: "destructive" });
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkExport = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkActing(true);
    try {
      const res = await fetch("/api/admin/export-selected", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selectedIds] }),
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("Content-Disposition");
      a.download = disposition?.match(/filename="(.+)"/)?.[1] || `nixron-export-${selectedIds.size}-tools.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Export complete", description: `${selectedIds.size} tool(s) exported.` });
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setIsBulkActing(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight" data-testid="text-admin-tools-title">Tools</h1>
        <p className="text-muted-foreground text-sm mt-1">Add, generate, and manage AI tools.</p>
      </div>

      <section className="mb-8 rounded-xl border border-border bg-card p-5" data-testid="section-generate">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="font-semibold text-lg">Add Tools</h2>
          <div className="flex gap-1 ml-auto">
            <Button
              variant={mode === "single" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("single")}
              className="text-xs gap-1"
              data-testid="button-mode-single"
            >
              <Globe className="w-3 h-3" /> Single
            </Button>
            <Button
              variant={mode === "bulk" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("bulk")}
              className="text-xs gap-1"
              data-testid="button-mode-bulk"
            >
              <List className="w-3 h-3" /> Bulk
            </Button>
          </div>
        </div>

        {mode === "single" ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={singleDomain}
                onChange={(e) => setSingleDomain(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSingleGenerate()}
                placeholder="e.g. canva.com or notion.so"
                className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                disabled={isGenerating}
                data-testid="input-single-domain"
              />
              <Button
                onClick={handleSingleGenerate}
                disabled={isGenerating || !singleDomain.trim()}
                className="gap-1.5"
                data-testid="button-generate-single"
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Generate
              </Button>
            </div>
            {pipelineStep && <PipelineProgressBar currentStep={pipelineStep} />}
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              value={bulkDomains}
              onChange={(e) => setBulkDomains(e.target.value)}
              placeholder={"Enter one domain per line:\ncanva.com\nnotion.so\nlinear.app\nfigma.com"}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y min-h-[100px]"
              rows={6}
              disabled={isGenerating}
              data-testid="input-bulk-domains"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {bulkDomains.split("\n").filter((d) => d.trim()).length} domains (max 1000)
              </span>
              <Button
                onClick={handleBulkGenerate}
                disabled={isGenerating || !bulkDomains.trim()}
                className="gap-1.5"
                data-testid="button-generate-bulk"
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Generate All
              </Button>
            </div>
            {bulkProgress && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Processing...</span>
                  <span>{bulkProgress.current} / {bulkProgress.total}</span>
                </div>
                <div className="w-full bg-muted rounded-full h-1.5">
                  <div
                    className="bg-primary rounded-full h-1.5 transition-all duration-300"
                    style={{ width: `${(bulkProgress.current / bulkProgress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {lastGenerationUsage && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground bg-muted/40 border border-border rounded-lg px-4 py-2.5 mb-6" data-testid="ai-usage-summary">
          <Sparkles className="w-3.5 h-3.5 shrink-0 text-blue-500" />
          <span>
            <span className="font-medium text-foreground">{lastGenerationUsage.totalTokens.toLocaleString()}</span> tokens used
            <span className="mx-1.5 opacity-40">·</span>
            prompt <span className="font-medium text-foreground">{lastGenerationUsage.promptTokens.toLocaleString()}</span>
            <span className="mx-1 opacity-40">+</span>
            completion <span className="font-medium text-foreground">{lastGenerationUsage.completionTokens.toLocaleString()}</span>
            <span className="mx-1.5 opacity-40">·</span>
            est. cost <span className="font-medium text-foreground">~${lastGenerationUsage.estimatedCostUsd.toFixed(4)}</span>
          </span>
        </div>
      )}

      {generatedTools.length > 0 && (
        <section className="mb-8" data-testid="section-preview">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-lg">Preview ({generatedTools.length})</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGeneratedTools([])}
              className="text-xs gap-1"
              data-testid="button-discard-all"
            >
              <X className="w-3 h-3" /> Discard All
            </Button>
          </div>
          <div className="space-y-3">
            {generatedTools.map((tool) => (
              <ToolPreviewCard
                key={tool.slug}
                tool={tool}
                onSave={() => saveMutation.mutate(tool)}
                onDiscard={() => setGeneratedTools((prev) => prev.filter((t) => t.slug !== tool.slug))}
                isSaving={savingSlug === tool.slug}
              />
            ))}
          </div>
        </section>
      )}

      <section data-testid="section-tools-list">
        <div className="flex flex-col gap-3 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="font-semibold text-lg">
                All Tools ({(showMissingOnly || showBlockedOnly || verifiedFilter !== "all" || searchQuery.trim())
                  ? `${visibleTools.length} of ${tools?.length || 0}`
                  : tools?.length || 0})
              </h2>
              {visibleTools.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none" data-testid="label-select-all">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                    data-testid="checkbox-select-all"
                  />
                  {allVisibleSelected ? "Deselect all" : "Select all"}
                </label>
              )}
            </div>
            <div className="flex items-center gap-2">
            <Button
              variant={showMissingOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setShowMissingOnly((v) => !v)}
              className="text-xs gap-1"
              data-testid="button-filter-missing-screenshot"
            >
              <ImageOff className="w-3 h-3" /> Missing screenshot
            </Button>
            <Button
              variant={showBlockedOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setShowBlockedOnly((v) => !v)}
              className={`text-xs gap-1 ${showBlockedOnly ? "bg-red-600 hover:bg-red-700 text-white" : "text-red-600 border-red-300 hover:bg-red-50"}`}
              data-testid="button-filter-site-blocked"
            >
              <X className="w-3 h-3" /> Site Blocked
            </Button>
            <Button
              variant={verifiedFilter === "verified" ? "default" : "outline"}
              size="sm"
              onClick={() => setVerifiedFilter((v) => v === "verified" ? "all" : "verified")}
              className={`text-xs gap-1 ${verifiedFilter === "verified" ? "bg-green-600 hover:bg-green-700 text-white" : "text-green-600 border-green-300 hover:bg-green-50"}`}
              data-testid="button-filter-verified"
            >
              <Check className="w-3 h-3" /> Verified
            </Button>
            <Button
              variant={verifiedFilter === "unverified" ? "default" : "outline"}
              size="sm"
              onClick={() => setVerifiedFilter((v) => v === "unverified" ? "all" : "unverified")}
              className={`text-xs gap-1 ${verifiedFilter === "unverified" ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-amber-600 border-amber-300 hover:bg-amber-50"}`}
              data-testid="button-filter-unverified"
            >
              <X className="w-3 h-3" /> Unverified
            </Button>
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, tagline, URL or tag…"
            className="w-full pl-9 pr-8 py-2 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            data-testid="input-search-tools"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        </div>

        {selectedIds.size > 0 && (
          <div className="sticky top-0 z-20 flex items-center gap-2 mb-3 px-4 py-2.5 rounded-lg border border-primary/30 bg-primary/5 backdrop-blur-sm" data-testid="bulk-action-bar">
            <span className="text-sm font-medium mr-2" data-testid="text-selected-count">{selectedIds.size} selected</span>
            <Button size="sm" variant="outline" onClick={handleBulkPublish} disabled={isBulkActing} className="text-xs gap-1 border-green-500/40 text-green-600 hover:bg-green-500/10" data-testid="button-bulk-publish">
              {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} Publish
            </Button>
            <Button size="sm" variant="outline" onClick={handleBulkDraft} disabled={isBulkActing} className="text-xs gap-1 border-amber-500/40 text-amber-600 hover:bg-amber-500/10" data-testid="button-bulk-draft">
              {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />} Move to Draft
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowDeleteConfirm(true)} disabled={isBulkActing} className="text-xs gap-1 border-red-500/40 text-red-600 hover:bg-red-500/10" data-testid="button-bulk-delete">
              {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />} Delete
            </Button>
            <Button size="sm" variant="outline" onClick={handleBulkRegenerate} disabled={isBulkActing} className="text-xs gap-1 border-blue-500/40 text-blue-600 hover:bg-blue-500/10" data-testid="button-bulk-regenerate">
              {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Regenerate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowBulkSchedule((v) => !v)} disabled={isBulkActing} className="text-xs gap-1 border-purple-500/40 text-purple-600 hover:bg-purple-500/10" data-testid="button-bulk-schedule-toggle">
              <Clock className="w-3 h-3" /> Schedule
            </Button>
            {showBulkSchedule && (
              <div className="flex items-center gap-1.5">
                <input
                  type="datetime-local"
                  value={bulkScheduleDate}
                  onChange={(e) => setBulkScheduleDate(e.target.value)}
                  className="text-xs px-2 py-1 border border-border rounded bg-background"
                  min={new Date().toISOString().slice(0, 16)}
                  data-testid="input-bulk-schedule-date"
                />
                <Button size="sm" variant="outline" onClick={handleBulkSchedule} disabled={isBulkActing || !bulkScheduleDate} className="text-xs gap-1 border-purple-500/40 text-purple-600 hover:bg-purple-500/10" data-testid="button-bulk-schedule-confirm">
                  {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                </Button>
              </div>
            )}
            <Button size="sm" variant="outline" onClick={handleBulkExport} disabled={isBulkActing} className="text-xs gap-1 border-teal-500/40 text-teal-600 hover:bg-teal-500/10" data-testid="button-bulk-export">
              {isBulkActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />} Export
            </Button>
            {bulkRegenProgress && (
              <span className="text-xs text-muted-foreground ml-2">{bulkRegenProgress.done}/{bulkRegenProgress.total}</span>
            )}
            <Button size="sm" variant="ghost" onClick={() => { setSelectedIds(new Set()); setShowBulkSchedule(false); setBulkScheduleDate(""); }} className="text-xs ml-auto" data-testid="button-clear-selection">
              <X className="w-3 h-3" /> Clear
            </Button>
          </div>
        )}

        <div className="rounded-xl border border-border bg-card p-4">
          {toolsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : tools && tools.length > 0 ? (
            (() => {
              return visibleTools.length > 0 ? (
                <div>
                  {visibleTools.map((tool) => (
                    <ExistingToolRow
                      key={tool.id}
                      tool={tool}
                      onDelete={() => deleteMutation.mutate(tool.id)}
                      isDeleting={deletingId === tool.id}
                      onRegenerate={() => handleRegenerate(tool.id)}
                      isRegenerating={regeneratingId === tool.id}
                      regenStep={regeneratingId === tool.id ? regenStep : null}
                      tokenUsage={generationTokenMap[tool.slug]}
                      allCategories={categories ?? []}
                      allTags={allTags ?? []}

                      isSelected={selectedIds.has(tool.id)}
                      onToggleSelect={() => toggleSelect(tool.id)}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">No tools match the current filter.</p>
              );
            })()
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No tools yet. Add one above.</p>
          )}
        </div>
      </section>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.size} tool(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The selected tools and all associated data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}