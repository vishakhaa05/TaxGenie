import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileCheck2, Loader2, Shield } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  getTaxProfileApi,
  TaxProfileData,
  updateTaxProfileApi,
} from "@/features/tax-profile/api";

const INCOME_SOURCE_OPTIONS = [
  { id: "salary", label: "Salary" },
  { id: "houseProperty", label: "House Property" },
  { id: "business", label: "Business" },
  { id: "professional", label: "Professional / Freelance" },
  { id: "capitalGains", label: "Capital Gains" },
  { id: "interest", label: "Interest Income" },
  { id: "dividend", label: "Dividend Income" },
  { id: "other", label: "Other Sources" },
  { id: "foreign", label: "Foreign Income" },
];

export const TaxProfileSection: React.FC = () => {
  const [profile, setProfile] = useState<TaxProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [ageCategory, setAgeCategory] = useState<"below60" | "senior" | "superSenior">("below60");
  const [residentialStatus, setResidentialStatus] = useState<"resident" | "rnor" | "nonResident">("resident");
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [employmentType, setEmploymentType] = useState<TaxProfileData["employmentType"]>("salaried");
  const [incomeSources, setIncomeSources] = useState<string[]>(["salary"]);
  const [tdsPaid, setTdsPaid] = useState<string>("0");
  const [advanceTaxPaid, setAdvanceTaxPaid] = useState<string>("0");
  const [aiDocumentConsent, setAiDocumentConsent] = useState(false);

  useEffect(() => {
    let mounted = true;
    getTaxProfileApi()
      .then((data) => {
        if (!mounted) return;
        setProfile(data);
        setFullName(data.fullName || "");
        setDateOfBirth(data.dateOfBirth || "");
        setAgeCategory(data.ageCategory || "below60");
        setResidentialStatus(data.residentialStatus || "resident");
        setFinancialYear(data.financialYear || "2026-27");
        setEmploymentType(data.employmentType || "salaried");
        setIncomeSources(data.incomeSources?.length ? data.incomeSources : ["salary"]);
        setTdsPaid(String(data.tdsPaid || 0));
        setAdvanceTaxPaid(String(data.advanceTaxPaid || 0));
        setAiDocumentConsent(Boolean(data.aiDocumentConsent));
      })
      .catch(() => {
        // handled silently on initial fetch
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleIncomeSource = (id: string) => {
    setIncomeSources((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateTaxProfileApi({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim(),
        ageCategory,
        residentialStatus,
        financialYear,
        employmentType,
        incomeSources: incomeSources.length ? incomeSources : ["salary"],
        tdsPaid: Math.max(0, Number(tdsPaid) || 0),
        advanceTaxPaid: Math.max(0, Number(advanceTaxPaid) || 0),
        aiDocumentConsent,
      });
      setProfile(updated);
      toast.success("Taxpayer financial profile saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update tax profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-[#E5E7EB] dark:border-slate-800 shadow-xs">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#635BFF]" />
            <span>Taxpayer Financial Profile</span>
          </CardTitle>
          <CardDescription>
            Used to personalize regime calculations, TDS credits, and eligible tax rules.
          </CardDescription>
        </div>
        {profile && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EEF2FF] dark:bg-[#1E1B4B] border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-[#172554] dark:text-[#C7D2FE]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>{profile.completionPercent}% Complete</span>
          </div>
        )}
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[#64748B] py-6">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading taxpayer profile...</span>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tp-fullname">Full Name (as per PAN)</Label>
                <Input
                  id="tp-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-dob">Date of Birth</Label>
                <Input
                  id="tp-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-age">Age Category</Label>
                <select
                  id="tp-age"
                  value={ageCategory}
                  onChange={(e) => setAgeCategory(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="below60">Below 60 Years</option>
                  <option value="senior">Senior Citizen (60–79)</option>
                  <option value="superSenior">Super Senior (80+)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-res">Residential Status</Label>
                <select
                  id="tp-res"
                  value={residentialStatus}
                  onChange={(e) => setResidentialStatus(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="resident">Resident & Ordinarily Resident</option>
                  <option value="rnor">RNOR (Not Ordinarily Resident)</option>
                  <option value="nonResident">Non-Resident (NRI)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-fy">Financial Year (Assessment Year)</Label>
                <select
                  id="tp-fy"
                  value={financialYear}
                  onChange={(e) => setFinancialYear(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="2026-27">FY 2026-27 (AY 2027-28)</option>
                  <option value="2025-26">FY 2025-26 (AY 2026-27)</option>
                  <option value="2024-25">FY 2024-25 (AY 2025-26)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-emp">Employment Type</Label>
                <select
                  id="tp-emp"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="salaried">Salaried Employee</option>
                  <option value="professional">Professional / Freelancer</option>
                  <option value="business">Business Owner / MSME</option>
                  <option value="retired">Retired / Pensioner</option>
                  <option value="other">Other Sources</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tp-tds">TDS Already Deducted (₹)</Label>
                <Input
                  id="tp-tds"
                  type="number"
                  min={0}
                  value={tdsPaid}
                  onChange={(e) => setTdsPaid(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-adv">Advance Tax Paid (₹)</Label>
                <Input
                  id="tp-adv"
                  type="number"
                  min={0}
                  value={advanceTaxPaid}
                  onChange={(e) => setAdvanceTaxPaid(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Active Income Sources</Label>
              <div className="flex flex-wrap gap-2">
                {INCOME_SOURCE_OPTIONS.map((src) => {
                  const active = incomeSources.includes(src.id);
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => toggleIncomeSource(src.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#172554] text-white border-[#172554] dark:bg-[#635BFF] dark:border-[#635BFF]"
                          : "bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-slate-800"
                      }`}
                    >
                      {src.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/60 border border-[#E5E7EB] dark:border-slate-700 flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#635BFF] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    AI Assistant & Document Context Consent
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                    Allow TaxGenie AI to reference your saved tax profile and confirmed calculations for personalised answers. You can revoke this anytime.
                  </p>
                </div>
              </div>
              <Switch
                checked={aiDocumentConsent}
                onCheckedChange={setAiDocumentConsent}
                aria-label="Allow AI context consent"
              />
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="bg-[#172554] hover:bg-[#1E3A8A] dark:bg-[#635BFF] dark:hover:bg-[#7C75FF] text-white"
            >
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Financial Profile
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
};
