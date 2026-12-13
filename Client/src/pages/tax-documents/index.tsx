import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  FolderLock,
  UploadCloud,
  FileText,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X,
  RefreshCw,
  FileSpreadsheet,
  Image as ImageIcon,
} from "lucide-react";
import {
  DOCUMENT_TYPE_LABELS,
  TaxDocumentItem,
  deleteTaxDocument,
  listTaxDocuments,
  reviewTaxDocument,
  uploadTaxDocument,
} from "@/features/documents/api";
import { getTaxProfileApi } from "@/features/tax-profile/api";

const STATUS_BADGE: Record<TaxDocumentItem["status"], { label: string; className: string }> = {
  uploading: { label: "Uploading", className: "bg-slate-100 text-slate-700 border-slate-300" },
  processing: { label: "Processing", className: "bg-blue-50 text-blue-700 border-blue-200" },
  extracting: { label: "Extracting Data", className: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  validating: { label: "Validating", className: "bg-purple-50 text-purple-700 border-purple-200" },
  review_required: { label: "Review Required", className: "bg-amber-50 text-amber-800 border-amber-300" },
  completed: { label: "Verified & Saved", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  failed: { label: "Failed", className: "bg-red-50 text-red-700 border-red-200" },
};

const EDITABLE_NUMERIC_FIELDS = [
  { key: "grossSalary", label: "Gross Salary (₹)" },
  { key: "standardDeduction", label: "Standard Deduction (₹)" },
  { key: "sec80C", label: "Section 80C (₹)" },
  { key: "sec80D", label: "Section 80D (₹)" },
  { key: "tdsDeducted", label: "TDS Deducted (₹)" },
  { key: "interestIncome", label: "Interest Income (₹)" },
  { key: "totalAmount", label: "Total / Invoice Amount (₹)" },
];

const EDITABLE_TEXT_FIELDS = [
  { key: "pan", label: "PAN" },
  { key: "tan", label: "TAN" },
  { key: "gstin", label: "GSTIN" },
  { key: "financialYearDetected", label: "Detected FY" },
];

export default function TaxDocuments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "all";

  const [documents, setDocuments] = useState<TaxDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [docType, setDocType] = useState<string>("other");
  const [financialYear, setFinancialYear] = useState<string>("2026-27");
  const [useAiExtraction, setUseAiExtraction] = useState<boolean>(true);
  const [aiConsentEnabled, setAiConsentEnabled] = useState<boolean>(false);

  // Review drawer state
  const [reviewTarget, setReviewTarget] = useState<TaxDocumentItem | null>(null);
  const [draftFields, setDraftFields] = useState<Record<string, any>>({});
  const [reviewNotes, setReviewNotes] = useState("");
  const [applyToProfile, setApplyToProfile] = useState(true);
  const [savingReview, setSavingReview] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const filterType =
        activeTab === "form_16" || activeTab === "ais" || activeTab === "form_26as"
          ? activeTab
          : undefined;
      const [docs, profile] = await Promise.all([
        listTaxDocuments(filterType ? { documentType: filterType } : undefined),
        getTaxProfileApi().catch(() => null),
      ]);
      setDocuments(docs);
      if (profile) {
        setAiConsentEnabled(Boolean(profile.aiDocumentConsent));
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not load your documents");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileUpload = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File exceeds 10 MB size limit.");
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadTaxDocument({
        file,
        documentType:
          activeTab === "form_16" || activeTab === "ais" || activeTab === "form_26as"
            ? activeTab
            : docType,
        financialYear,
        useAiExtraction: aiConsentEnabled && useAiExtraction,
      });

      setDocuments((prev) => [uploaded, ...prev]);
      toast.success("Document uploaded & processed. Review extracted fields before saving.");
      openReviewDrawer(uploaded);
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload document");
    } finally {
      setUploading(false);
    }
  };

  const openReviewDrawer = (doc: TaxDocumentItem) => {
    setReviewTarget(doc);
    setDraftFields({ ...(doc.verifiedFields || doc.extractedFields || {}) });
    setReviewNotes(doc.reviewNotes || "");
    setApplyToProfile(true);
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSavingReview(true);
    try {
      const cleanedFields: Record<string, any> = { ...draftFields };
      for (const f of EDITABLE_NUMERIC_FIELDS) {
        if (cleanedFields[f.key] !== undefined && cleanedFields[f.key] !== "") {
          const n = Number(cleanedFields[f.key]);
          if (Number.isFinite(n) && n >= 0) cleanedFields[f.key] = n;
          else delete cleanedFields[f.key];
        }
      }
      const updated = await reviewTaxDocument(reviewTarget.id, {
        verifiedFields: cleanedFields,
        documentType: reviewTarget.documentType,
        financialYear: reviewTarget.financialYear,
        reviewNotes,
        applyToProfile,
      });
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setReviewTarget(null);
      toast.success("Verified document fields saved.");
    } catch (err: any) {
      toast.error(err?.message || "Could not confirm review");
    } finally {
      setSavingReview(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTaxDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      if (reviewTarget?.id === id) setReviewTarget(null);
      toast.success("Document deleted permanently.");
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getFileIcon = (mime: string) => {
    if (mime.includes("csv") || mime.includes("excel") || mime.includes("spreadsheet")) {
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
    }
    if (mime.startsWith("image/")) {
      return <ImageIcon className="w-5 h-5 text-indigo-600" />;
    }
    return <FileText className="w-5 h-5 text-indigo-600" />;
  };

  const filteredDocs =
    activeTab === "review"
      ? documents.filter((d) => d.status === "review_required")
      : documents;

  return (
    <PageLayout
      title="Document Intelligence"
      subtitle="Upload Form 16, AIS, Form 26AS, salary slips, and GST statements with verification before calculations"
      rightAction={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5 px-3 py-1 bg-indigo-50/70 text-[#172554] dark:text-indigo-200 border-indigo-200">
            <ShieldCheck className="w-3.5 h-3.5 text-[#635BFF]" />
            Isolated Per-User Vault
          </Badge>
          <Button variant="outline" size="sm" onClick={loadData} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Category Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => setSearchParams(val === "all" ? {} : { tab: val })}
        >
          <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/60 p-1">
            <TabsTrigger value="all">All Documents ({documents.length})</TabsTrigger>
            <TabsTrigger value="form_16">Form 16</TabsTrigger>
            <TabsTrigger value="ais">AIS / TIS</TabsTrigger>
            <TabsTrigger value="form_26as">Form 26AS</TabsTrigger>
            <TabsTrigger value="review">
              Review Queue ({documents.filter((d) => d.status === "review_required").length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Upload Panel */}
          <Card className="lg:col-span-5 border-border/80 shadow-xs">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-[#635BFF]" />
                Upload Tax or GST Document
              </CardTitle>
              <CardDescription>
                Supports PDF, JPG, PNG, CSV, XLS, XLSX (max 10 MB). Duplicates are flagged automatically via SHA-256.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Document Type</Label>
                  <Select value={docType} onValueChange={setDocType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DOCUMENT_TYPE_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Financial Year</Label>
                  <Select value={financialYear} onValueChange={setFinancialYear}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2026-27">FY 2026-27</SelectItem>
                      <SelectItem value="2025-26">FY 2025-26</SelectItem>
                      <SelectItem value="2024-25">FY 2024-25</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border/70 p-3 bg-muted/20">
                <div className="space-y-0.5 pr-2">
                  <div className="text-xs font-semibold">AI Image OCR Extraction</div>
                  <div className="text-[11px] text-muted-foreground">
                    {aiConsentEnabled ? (
                      "Consent enabled — images may use Gemini OCR before manual review."
                    ) : (
                      <>
                        Consent is off.{" "}
                        <Link to="/account/profile" className="text-[#635BFF] underline">
                          Enable in Profile
                        </Link>
                      </>
                    )}
                  </div>
                </div>
                <Switch
                  checked={aiConsentEnabled && useAiExtraction}
                  disabled={!aiConsentEnabled}
                  onCheckedChange={setUseAiExtraction}
                />
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  handleFileUpload(file);
                }}
                onClick={() => !uploading && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? "border-[#635BFF] bg-[#635BFF]/5"
                    : "border-border hover:border-[#635BFF]/60 hover:bg-muted/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.csv,.xls,.xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    handleFileUpload(file);
                    e.target.value = "";
                  }}
                />
                <UploadCloud className="w-8 h-8 mx-auto mb-2 text-[#635BFF]" />
                <p className="text-sm font-medium">
                  {uploading ? "Processing & Extracting..." : "Drag & drop file here, or click to browse"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Extracted values always require your confirmation before affecting tax numbers.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Document Repository */}
          <Card className="lg:col-span-7 border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Document History & Verification</CardTitle>
                <CardDescription>
                  Audit-ready log with status pipeline, duplicate alerts, and field confirmation
                </CardDescription>
              </div>
              <Badge variant="secondary" className="tabular-nums">
                {filteredDocs.length} document{filteredDocs.length === 1 ? "" : "s"}
              </Badge>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((k) => (
                    <div key={k} className="h-16 rounded-xl bg-muted animate-pulse" />
                  ))}
                </div>
              ) : filteredDocs.length === 0 ? (
                <div className="text-center py-12 border border-dashed rounded-2xl">
                  <FolderLock className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                  <p className="text-sm font-medium">No documents uploaded in this view</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Upload your Form 16, AIS, 26AS, or GST CSV/XLSX sheet to start structured extraction.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredDocs.map((doc) => {
                    const badge = STATUS_BADGE[doc.status] || STATUS_BADGE.review_required;
                    return (
                      <div
                        key={doc.id}
                        className="p-4 rounded-xl border border-border/80 bg-card hover:border-[#635BFF]/40 transition-colors space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 shrink-0">
                              {getFileIcon(doc.mimeType)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm truncate max-w-[240px]">
                                  {doc.fileName}
                                </span>
                                <Badge variant="outline" className={`text-[11px] ${badge.className}`}>
                                  {badge.label}
                                </Badge>
                                {doc.duplicateOfId && (
                                  <Badge variant="outline" className="text-[11px] bg-amber-50 text-amber-800 border-amber-300">
                                    Duplicate File
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
                                <span>{DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}</span>
                                <span>•</span>
                                <span>FY {doc.financialYear}</span>
                                <span>•</span>
                                <span className="tabular-nums">{formatBytes(doc.fileSize)}</span>
                                <span>•</span>
                                <span className="tabular-nums">Confidence: {doc.confidenceScore}%</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant={doc.status === "review_required" ? "default" : "outline"}
                              onClick={() => openReviewDrawer(doc)}
                              className={
                                doc.status === "review_required"
                                  ? "bg-[#635BFF] hover:bg-[#5249F5] text-white h-8 text-xs gap-1"
                                  : "h-8 text-xs gap-1"
                              }
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {doc.status === "completed" ? "Inspect" : "Review & Confirm"}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:bg-destructive/10"
                              onClick={() => handleDelete(doc.id)}
                              title="Delete document"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>

                        {doc.validationIssues.length > 0 && (
                          <div className="rounded-lg bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/70 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                            <div className="space-y-0.5">
                              {doc.validationIssues.map((iss, i) => (
                                <p key={i}>{iss.message}</p>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Review & Confirm Modal */}
        {reviewTarget && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border-border">
              <CardHeader className="flex flex-row items-start justify-between border-b border-border/60 pb-4">
                <div>
                  <CardTitle className="text-lg">Review & Verify Extracted Fields</CardTitle>
                  <CardDescription className="mt-1">
                    {reviewTarget.fileName} • Status:{" "}
                    <strong>{STATUS_BADGE[reviewTarget.status]?.label}</strong>
                  </CardDescription>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setReviewTarget(null)}>
                  <X className="w-4 h-4" />
                </Button>
              </CardHeader>

              <form onSubmit={handleConfirmReview}>
                <CardContent className="space-y-5 pt-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {EDITABLE_NUMERIC_FIELDS.map((f) => (
                      <div key={f.key} className="space-y-1.5">
                        <Label className="text-xs font-medium">{f.label}</Label>
                        <Input
                          type="number"
                          min={0}
                          step="1"
                          value={draftFields[f.key] ?? ""}
                          onChange={(e) =>
                            setDraftFields((prev) => ({ ...prev, [f.key]: e.target.value }))
                          }
                          placeholder="0"
                          className="tabular-nums"
                        />
                      </div>
                    ))}
                    {EDITABLE_TEXT_FIELDS.map((f) => (
                      <div key={f.key} className="space-y-1.5">
                        <Label className="text-xs font-medium">{f.label}</Label>
                        <Input
                          value={draftFields[f.key] ?? ""}
                          onChange={(e) =>
                            setDraftFields((prev) => ({ ...prev, [f.key]: e.target.value }))
                          }
                          placeholder="Not detected"
                        />
                      </div>
                    ))}
                  </div>

                  {typeof draftFields.rowCount === "number" && (
                    <div className="rounded-xl border border-border/70 p-3 bg-muted/20 text-xs space-y-1">
                      <div className="font-semibold">
                        Spreadsheet Summary ({draftFields.sheetName || "Sheet1"} • {draftFields.rowCount} rows)
                      </div>
                      <div className="text-muted-foreground tabular-nums">
                        Taxable: ₹{Number(draftFields.totalTaxableValue || 0).toLocaleString("en-IN")} • GST: ₹
                        {Number(draftFields.totalGstAmount || 0).toLocaleString("en-IN")} • Total: ₹
                        {Number(draftFields.totalAmount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Review Notes</Label>
                    <Input
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Optional note about verified amounts..."
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border/70 p-3 bg-indigo-50/40 dark:bg-indigo-950/20">
                    <div>
                      <div className="text-xs font-semibold">Sync TDS to Financial Profile</div>
                      <div className="text-[11px] text-muted-foreground">
                        Updates your saved TDS paid in Tax Profile if TDS Deducted is entered above.
                      </div>
                    </div>
                    <Switch checked={applyToProfile} onCheckedChange={setApplyToProfile} />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/60">
                    <Button type="button" variant="outline" onClick={() => setReviewTarget(null)}>
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={savingReview}
                      className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {savingReview ? "Saving..." : "Confirm & Mark Verified"}
                    </Button>
                  </div>
                </CardContent>
              </form>
            </Card>
          </div>
        )}
      </div>
    </PageLayout>
  );
}
