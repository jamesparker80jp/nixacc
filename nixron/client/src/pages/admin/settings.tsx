import { useState, useRef } from "react";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Download, Upload, Database, Eye, EyeOff } from "lucide-react";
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

export default function AdminSettingsPage() {
  const { toast } = useToast();

  const [isExporting, setIsExporting] = useState(false);

  const [isImporting, setIsImporting] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showFileConfirm, setShowFileConfirm] = useState(false);
  const [importResult, setImportResult] = useState<{ categories: number; tools: number; screenshots: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isMigrating, setIsMigrating] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [showDbConfirm, setShowDbConfirm] = useState(false);
  const [migrateResult, setMigrateResult] = useState<{ categories: number; tools: number; images: number; upvotes: number } | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await fetch("/api/admin/export");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.headers.get("Content-Disposition")?.match(/filename="(.+)"/)?.[1] || "backup.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Export complete", description: "Backup downloaded successfully." });
    } catch (error) {
      toast({ title: "Export failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileImport = async () => {
    if (!pendingFile) return;
    const file = pendingFile;
    setPendingFile(null);
    setShowFileConfirm(false);
    setIsImporting(true);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append("backup", file);
      const res = await fetch("/api/admin/import", { method: "POST", body: formData });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Import failed");
      setImportResult(result.imported);
      queryClient.invalidateQueries();
      toast({ title: "Import complete", description: `Restored ${result.imported.tools} tools and ${result.imported.categories} categories.` });
    } catch (error) {
      toast({ title: "Import failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const handleMigrate = async () => {
    setShowDbConfirm(false);
    setIsMigrating(true);
    setMigrateResult(null);
    try {
      const res = await fetch("/api/admin/migrate-from-db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Migration failed");
      setMigrateResult(result.migrated);
      setSourceUrl("");
      queryClient.invalidateQueries();
      toast({
        title: "Migration complete",
        description: `Imported ${result.migrated.tools} tools, ${result.migrated.categories} categories, ${result.migrated.images} screenshots.`,
      });
    } catch (error) {
      toast({ title: "Migration failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
    } finally {
      setIsMigrating(false);
    }
  };

  const canMigrate = sourceUrl.trim().startsWith("postgresql://") || sourceUrl.trim().startsWith("postgres://");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight" data-testid="text-admin-settings-title">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Backup, restore, and manage your data.</p>
      </div>

      {/* Export */}
      <section className="rounded-xl border border-border bg-card p-5 mb-4" data-testid="section-backup">
        <h2 className="font-semibold text-lg mb-1">Export Backup</h2>
        <p className="text-xs text-muted-foreground mb-4">Download your entire database including tools, categories, and screenshots as a ZIP file.</p>
        <Button onClick={handleExport} disabled={isExporting} variant="outline" className="gap-2" data-testid="button-export">
          {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Export Backup
        </Button>
      </section>

      {/* Import from ZIP file */}
      <section className="rounded-xl border border-border bg-card p-5 mb-4" data-testid="section-import-file">
        <h2 className="font-semibold text-lg mb-1">Import from ZIP File</h2>
        <p className="text-xs text-muted-foreground mb-4">Restore from a previously exported backup ZIP file. Existing tools with the same slug will be updated.</p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) { setPendingFile(file); setShowFileConfirm(true); }
            e.target.value = "";
          }}
          disabled={isImporting}
          data-testid="input-import-file"
        />
        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={isImporting}
          variant="outline"
          className="gap-2"
          data-testid="button-import"
        >
          {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {isImporting ? "Importing…" : "Import ZIP File"}
        </Button>
        {importResult && (
          <div className="mt-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm" data-testid="text-import-result">
            <p className="font-medium text-emerald-700 dark:text-emerald-400">Import successful!</p>
            <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">
              {importResult.categories} categories · {importResult.tools} tools · {importResult.screenshots} screenshots restored.
            </p>
          </div>
        )}
      </section>

      {/* Import from database URL */}
      <section className="rounded-xl border border-border bg-card p-5" data-testid="section-migrate">
        <h2 className="font-semibold text-lg mb-1">Import from Database</h2>
        <p className="text-xs text-muted-foreground mb-4">
          Copy everything directly from another database — no file needed. Paste the source database connection string below. It is never stored.
        </p>
        <div className="space-y-3 max-w-xl">
          <div>
            <Label htmlFor="source-url" className="text-sm mb-1.5 block">Source Database URL</Label>
            <div className="relative">
              <Input
                id="source-url"
                type={showUrl ? "text" : "password"}
                placeholder="postgresql://user:password@host/dbname"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                disabled={isMigrating}
                className="pr-10 font-mono text-xs"
                data-testid="input-source-url"
              />
              <button
                type="button"
                onClick={() => setShowUrl((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                tabIndex={-1}
              >
                {showUrl ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">Find this in your Replit under Tools → PostgreSQL → Connection String.</p>
          </div>
          <Button
            onClick={() => setShowDbConfirm(true)}
            disabled={isMigrating || !canMigrate}
            className="gap-2"
            data-testid="button-migrate"
          >
            {isMigrating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
            {isMigrating ? "Migrating…" : "Migrate from Source"}
          </Button>
        </div>
        {migrateResult && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm" data-testid="text-migrate-result">
            <p className="font-medium text-emerald-700 dark:text-emerald-400">Migration complete!</p>
            <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">
              {migrateResult.categories} categories · {migrateResult.tools} tools · {migrateResult.images} screenshots · {migrateResult.upvotes} upvotes imported.
            </p>
          </div>
        )}
      </section>

      {/* File import confirmation */}
      <AlertDialog open={showFileConfirm} onOpenChange={(open) => { if (!open) { setPendingFile(null); setShowFileConfirm(false); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Import ZIP Backup?</AlertDialogTitle>
            <AlertDialogDescription>
              This will merge the backup into your existing database. Existing tools with the same slug will be updated. New tools will be added.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setPendingFile(null); setShowFileConfirm(false); }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleFileImport}>Import</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DB migration confirmation */}
      <AlertDialog open={showDbConfirm} onOpenChange={setShowDbConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start Database Migration?</AlertDialogTitle>
            <AlertDialogDescription>
              This will copy all tools, categories, and screenshots from the source database into this one. Existing tools with the same slug will be updated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleMigrate}>Start Migration</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
