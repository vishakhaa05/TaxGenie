import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Trash2, Plus, Upload } from "lucide-react";
import {
  GstRegisterRow,
  SalesRegisterRow,
  addPurchaseRegisterEntry,
  deleteGstRegisterEntry,
  fetchGstRegisters,
  fetchSalesRegister,
  importGstRegisterRows,
} from "@/features/gst/workspaceApi";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(val || 0)}`;

export default function GstRegistersPage() {
  const location = useLocation();
  const initialTab = location.pathname.includes("purchase") ? "purchase" : "sales";
  const [tab, setTab] = useState(initialTab);

  const [sales, setSales] = useState<SalesRegisterRow[]>([]);
  const [purchases, setPurchases] = useState<GstRegisterRow[]>([]);
  const [gstr2b, setGstr2b] = useState<GstRegisterRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Manual purchase entry form
  const [supplierName, setSupplierName] = useState("");
  const [supplierGstin, setSupplierGstin] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [taxableValue, setTaxableValue] = useState("");
  const [cgst, setCgst] = useState("");
  const [sgst, setSgst] = useState("");
  const [igst, setIgst] = useState("");

  // Quick CSV import text (CSV format: SupplierName,GSTIN,InvoiceNo,YYYY-MM-DD,Taxable,CGST,SGST,IGST)
  const [importText, setImportText] = useState("");

  useEffect(() => {
    setTab(location.pathname.includes("purchase") ? "purchase" : "sales");
  }, [location.pathname]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRows, pRows, gRows] = await Promise.all([
        fetchSalesRegister(),
        fetchGstRegisters("purchase"),
        fetchGstRegisters("gstr2b"),
      ]);
      setSales(Array.isArray(sRows) ? sRows : []);
      setPurchases(Array.isArray(pRows) ? pRows : []);
      setGstr2b(Array.isArray(gRows) ? gRows : []);
    } catch (err: any) {
      toast.error(err?.message || "Sign in to access your GST registers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await addPurchaseRegisterEntry({
        supplierName,
        supplierGstin: supplierGstin.toUpperCase(),
        invoiceNumber,
        invoiceDate,
        taxableValue: Number(taxableValue) || 0,
        cgst: Number(cgst) || 0,
        sgst: Number(sgst) || 0,
        igst: Number(igst) || 0,
      });
      setPurchases((prev) => [created, ...prev]);
      setSupplierName("");
      setSupplierGstin("");
      setInvoiceNumber("");
      setTaxableValue("");
      setCgst("");
      setSgst("");
      setIgst("");
      toast.success("Purchase entry added to register.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to add purchase entry");
    }
  };

  const handleBulkCsvImport = async (entryType: "purchase" | "gstr2b") => {
    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error("Paste at least one CSV row first.");
      return;
    }
    const parsed = lines.map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      return {
        supplierName: cols[0] || "Vendor",
        supplierGstin: (cols[1] || "").toUpperCase(),
        invoiceNumber: cols[2] || "",
        invoiceDate: cols[3] || new Date().toISOString().slice(0, 10),
        taxableValue: Number(cols[4] || 0),
        cgst: Number(cols[5] || 0),
        sgst: Number(cols[6] || 0),
        igst: Number(cols[7] || 0),
      };
    });

    try {
      const res = await importGstRegisterRows(entryType, parsed);
      toast.success(`Imported ${res.insertedCount} ${entryType.toUpperCase()} row(s). (${res.errorCount} rejected)`);
      setImportText("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Bulk import failed");
    }
  };

  const handleDelete = async (id: string, type: "purchase" | "gstr2b") => {
    try {
      await deleteGstRegisterEntry(id);
      if (type === "purchase") setPurchases((p) => p.filter((x) => x.id !== id));
      else setGstr2b((g) => g.filter((x) => x.id !== id));
      toast.success("Deleted entry.");
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  return (
    <PageLayout
      title="GST Sales & Purchase Registers"
      subtitle="Track outward tax invoices alongside inward purchases and imported GSTR-2B supplier filings"
      addMarginTop
    >
      <Tabs value={tab} onValueChange={setTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="sales">Sales Register ({sales.length})</TabsTrigger>
          <TabsTrigger value="purchase">Purchase Register ({purchases.length})</TabsTrigger>
          <TabsTrigger value="gstr2b">GSTR-2B Import ({gstr2b.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="sales">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Outward Sales Register</CardTitle>
              <CardDescription>Auto-populated from your issued and paid GST invoices</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-24 bg-muted animate-pulse rounded-xl" />
              ) : sales.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  No issued sales invoices yet. Draft invoices appear after being issued.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Invoice #</th>
                        <th className="text-left py-2">Date</th>
                        <th className="text-left py-2">Customer</th>
                        <th className="text-left py-2">GSTIN</th>
                        <th className="text-right py-2">Taxable</th>
                        <th className="text-right py-2">Total GST</th>
                        <th className="text-right py-2">Grand Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sales.map((s) => (
                        <tr key={s.id} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5 font-semibold">{s.invoiceNumber}</td>
                          <td className="py-2.5">{s.invoiceDate}</td>
                          <td className="py-2.5">{s.customerName}</td>
                          <td className="py-2.5 font-mono">{s.customerGstin || "Unregistered"}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(s.taxableValue)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(s.totalTax)}</td>
                          <td className="py-2.5 text-right tabular-nums font-semibold">{formatINR(s.totalValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="purchase" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Purchase Invoice</CardTitle>
              <CardDescription>Record supplier invoices with valid 15-character GSTIN</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddPurchase} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <Label className="text-xs">Supplier Name</Label>
                  <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">Supplier GSTIN</Label>
                  <Input value={supplierGstin} onChange={(e) => setSupplierGstin(e.target.value)} placeholder="27AABCU9603R1ZM" required />
                </div>
                <div>
                  <Label className="text-xs">Invoice Number</Label>
                  <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">Invoice Date</Label>
                  <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">Taxable Value (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={taxableValue} onChange={(e) => setTaxableValue(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">CGST (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={cgst} onChange={(e) => setCgst(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">SGST (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={sgst} onChange={(e) => setSgst(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">IGST (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={igst} onChange={(e) => setIgst(e.target.value)} />
                </div>
                <div className="sm:col-span-4 flex justify-end">
                  <Button type="submit" size="sm" className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> Save Purchase Entry
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recorded Purchase Register</CardTitle>
            </CardHeader>
            <CardContent>
              {purchases.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">No purchase invoices recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Invoice #</th>
                        <th className="text-left py-2">Supplier & GSTIN</th>
                        <th className="text-left py-2">Date</th>
                        <th className="text-right py-2">Taxable</th>
                        <th className="text-right py-2">Total GST</th>
                        <th className="text-left py-2 pl-3">Status</th>
                        <th className="text-right py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {purchases.map((p) => (
                        <tr key={p.id} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5 font-semibold">{p.invoiceNumber}</td>
                          <td className="py-2.5">
                            <div>{p.supplierName}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">{p.supplierGstin}</div>
                          </td>
                          <td className="py-2.5">{p.invoiceDate}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(p.taxableValue)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(p.totalTax)}</td>
                          <td className="py-2.5 pl-3">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {p.reconciliationStatus.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleDelete(p.id, "purchase")}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="gstr2b" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#635BFF]" />
                Import GSTR-2B Lines (CSV Format)
              </CardTitle>
              <CardDescription>
                Format per line: SupplierName,SupplierGSTIN,InvoiceNo,YYYY-MM-DD,TaxableValue,CGST,SGST,IGST
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Apex Cloud Pvt Ltd,27AABCU9603R1ZM,INV2026001,2026-04-10,10000,900,900,0"
                className="w-full rounded-xl border border-input bg-background p-3 text-xs font-mono"
              />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={() => handleBulkCsvImport("purchase")}>
                  Import into Purchase Books
                </Button>
                <Button size="sm" className="bg-[#635BFF] hover:bg-[#5249F5] text-white" onClick={() => handleBulkCsvImport("gstr2b")}>
                  Import as GSTR-2B Portal Data
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Imported GSTR-2B Records</CardTitle>
            </CardHeader>
            <CardContent>
              {gstr2b.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">No GSTR-2B portal lines imported yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Invoice #</th>
                        <th className="text-left py-2">Supplier GSTIN</th>
                        <th className="text-left py-2">Date</th>
                        <th className="text-right py-2">Taxable</th>
                        <th className="text-right py-2">GST</th>
                        <th className="text-left py-2 pl-3">Status</th>
                        <th className="text-right py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {gstr2b.map((g) => (
                        <tr key={g.id} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5 font-semibold">{g.invoiceNumber}</td>
                          <td className="py-2.5 font-mono">{g.supplierGstin}</td>
                          <td className="py-2.5">{g.invoiceDate}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(g.taxableValue)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(g.totalTax)}</td>
                          <td className="py-2.5 pl-3">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {g.reconciliationStatus.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleDelete(g.id, "gstr2b")}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageLayout>
  );
}
