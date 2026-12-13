import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import CapitalGainModel, {
  ASSET_CLASSES,
  CapitalAssetClass,
} from "../models/capital-gain.model";
import { getDataDir, isMongoConnected } from "../utils/localStore";
import { BadRequestException, NotFoundException } from "../utils/app-error";

const CG_FILE = path.join(getDataDir(), "capital_gains.json");

function readJsonArr<T>(filePath: string): T[] {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) return [];
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8") || "[]");
  } catch {
    return [];
  }
}

function writeJsonArr<T>(filePath: string, data: T[]) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export interface CapitalGainInput {
  financialYear?: string;
  assetClass: CapitalAssetClass;
  assetName: string;
  buyDate: string;
  sellDate: string;
  buyValue: number;
  sellValue: number;
  transferExpenses?: number;
  exemptionSec54?: number;
  tds194S?: number;
  notes?: string;
}

export function evaluateCapitalGainTransaction(input: CapitalGainInput) {
  if (!ASSET_CLASSES.includes(input.assetClass)) {
    throw new BadRequestException("Unsupported capital asset class.", "VALIDATION_ERROR");
  }

  const buyMs = new Date(input.buyDate).getTime();
  const sellMs = new Date(input.sellDate).getTime();
  if (Number.isNaN(buyMs) || Number.isNaN(sellMs)) {
    throw new BadRequestException("Valid buyDate and sellDate are required.", "VALIDATION_ERROR");
  }
  if (sellMs < buyMs) {
    throw new BadRequestException("Sell date cannot precede buy date.", "VALIDATION_ERROR");
  }

  const holdingDays = Math.max(0, Math.round((sellMs - buyMs) / (1000 * 60 * 60 * 24)));
  const buyValue = Math.max(0, Number(input.buyValue) || 0);
  const sellValue = Math.max(0, Number(input.sellValue) || 0);
  // Section 115BBH allows ONLY cost of acquisition for VDA (transfer expenses disallowed)
  const transferExpenses =
    input.assetClass === "vda" ? 0 : Math.max(0, Number(input.transferExpenses) || 0);

  let gainClassification: "STCG" | "LTCG" | "VDA_FLAT_30" | "BUSINESS_SLAB" = "STCG";
  if (input.assetClass === "vda") {
    gainClassification = "VDA_FLAT_30";
  } else if (input.assetClass === "fno_intraday") {
    gainClassification = "BUSINESS_SLAB";
  } else if (input.assetClass === "debt_mf") {
    gainClassification = "STCG"; // Post-Apr 2023 specified mutual funds taxed at slab rates
  } else if (input.assetClass === "equity" || input.assetClass === "equity_mf") {
    gainClassification = holdingDays > 365 ? "LTCG" : "STCG";
  } else {
    // Property or unlisted/other (> 24 months = LTCG under Finance Act 2024 uniform 24m rule)
    gainClassification = holdingDays > 730 ? "LTCG" : "STCG";
  }

  const grossGain = round2(sellValue - buyValue - transferExpenses);
  const rawExemption =
    gainClassification === "LTCG" && grossGain > 0
      ? Math.max(0, Number(input.exemptionSec54) || 0)
      : 0;
  const exemptionSec54 = Math.min(grossGain > 0 ? grossGain : 0, rawExemption);
  const taxableGain = grossGain > 0 ? round2(grossGain - exemptionSec54) : grossGain;
  const tds194S = input.assetClass === "vda" ? Math.max(0, Number(input.tds194S) || 0) : 0;

  let estimatedTaxBeforeCess = 0;
  if (taxableGain > 0) {
    if (gainClassification === "VDA_FLAT_30") {
      estimatedTaxBeforeCess = round2(taxableGain * 0.3);
    } else if (
      gainClassification === "STCG" &&
      (input.assetClass === "equity" || input.assetClass === "equity_mf")
    ) {
      estimatedTaxBeforeCess = round2(taxableGain * 0.2);
    } else if (gainClassification === "LTCG") {
      estimatedTaxBeforeCess = round2(taxableGain * 0.125);
    }
  }

  return {
    holdingDays,
    gainClassification,
    buyValue,
    sellValue,
    transferExpenses,
    exemptionSec54,
    tds194S,
    grossGain,
    taxableGain,
    estimatedTaxBeforeCess,
  };
}

export class CapitalGainsService {
  private static formatRow(r: any) {
    return {
      id: String(r._id || r.id),
      financialYear: r.financialYear || "2026-27",
      assetClass: r.assetClass,
      assetName: r.assetName,
      buyDate: r.buyDate,
      sellDate: r.sellDate,
      holdingDays: Number(r.holdingDays || 0),
      gainClassification: r.gainClassification,
      buyValue: Number(r.buyValue || 0),
      sellValue: Number(r.sellValue || 0),
      transferExpenses: Number(r.transferExpenses || 0),
      exemptionSec54: Number(r.exemptionSec54 || 0),
      tds194S: Number(r.tds194S || 0),
      grossGain: Number(r.grossGain || 0),
      taxableGain: Number(r.taxableGain || 0),
      estimatedTaxBeforeCess: Number(r.estimatedTaxBeforeCess || 0),
      notes: r.notes || "",
      createdAt: r.createdAt,
    };
  }

  public static async addTransaction(userId: string, input: CapitalGainInput) {
    const evalRes = evaluateCapitalGainTransaction(input);
    const payload = {
      userId,
      financialYear: input.financialYear || "2026-27",
      assetClass: input.assetClass,
      assetName: String(input.assetName || "").trim() || input.assetClass.toUpperCase(),
      buyDate: input.buyDate,
      sellDate: input.sellDate,
      notes: String(input.notes || "").trim(),
      ...evalRes,
    };

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const created = await (CapitalGainModel as any).create(payload);
      return this.formatRow(created.toObject());
    }

    const rows = readJsonArr<any>(CG_FILE);
    const id = crypto.randomBytes(12).toString("hex");
    const now = new Date().toISOString();
    const record = { _id: id, id, ...payload, createdAt: now, updatedAt: now };
    rows.push(record);
    writeJsonArr(CG_FILE, rows);
    return this.formatRow(record);
  }

  public static async listTransactions(userId: string, financialYear?: string) {
    let rows: any[] = [];
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const query: any = { userId };
      if (financialYear) query.financialYear = financialYear;
      rows = await (CapitalGainModel as any).find(query).sort({ sellDate: -1 }).lean();
    } else {
      rows = readJsonArr<any>(CG_FILE)
        .filter((r) => String(r.userId) === String(userId))
        .filter((r) => (!financialYear ? true : r.financialYear === financialYear))
        .sort((a, b) => String(b.sellDate).localeCompare(String(a.sellDate)));
    }
    return rows.map((r) => this.formatRow(r));
  }

  public static async deleteTransaction(userId: string, txId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(txId)) {
        throw new NotFoundException("Transaction not found.", "RESOURCE_NOT_FOUND");
      }
      const res = await (CapitalGainModel as any).findOneAndDelete({ _id: txId, userId });
      if (!res) throw new NotFoundException("Transaction not found.", "RESOURCE_NOT_FOUND");
      return true;
    }

    const rows = readJsonArr<any>(CG_FILE);
    const exists = rows.some((r) => String(r._id || r.id) === String(txId) && String(r.userId) === String(userId));
    if (!exists) throw new NotFoundException("Transaction not found.", "RESOURCE_NOT_FOUND");
    writeJsonArr(
      CG_FILE,
      rows.filter((r) => !(String(r._id || r.id) === String(txId) && String(r.userId) === String(userId)))
    );
    return true;
  }

  public static summarizePortfolio(transactions: ReturnType<typeof CapitalGainsService.formatRow>[]) {
    let equityStcg = 0;
    let otherStcgSlab = 0;
    let ltcg112A = 0;
    let ltcgOther = 0;
    let stclPool = 0;
    let ltclPool = 0;
    let vdaGains = 0;
    let disallowedVdaLoss = 0;
    let totalTds194S = 0;
    let fnoBusinessNet = 0;

    for (const tx of transactions) {
      totalTds194S += tx.tds194S;
      if (tx.gainClassification === "VDA_FLAT_30") {
        // Section 115BBH: VDA losses cannot be set off even against other VDA gains
        if (tx.taxableGain > 0) vdaGains += tx.taxableGain;
        else disallowedVdaLoss += Math.abs(tx.taxableGain);
      } else if (tx.gainClassification === "BUSINESS_SLAB") {
        fnoBusinessNet += tx.taxableGain;
      } else if (tx.gainClassification === "LTCG") {
        if (tx.taxableGain < 0) ltclPool += Math.abs(tx.taxableGain);
        else if (tx.assetClass === "equity" || tx.assetClass === "equity_mf") ltcg112A += tx.taxableGain;
        else ltcgOther += tx.taxableGain;
      } else {
        if (tx.taxableGain < 0) stclPool += Math.abs(tx.taxableGain);
        else if (tx.assetClass === "equity" || tx.assetClass === "equity_mf") equityStcg += tx.taxableGain;
        else otherStcgSlab += tx.taxableGain;
      }
    }

    // Intra-year Set-Off Rules (Section 70/74):
    // 1. LTCL can offset ONLY LTCG (112A and property/other LTCG)
    let remainingLtcl = ltclPool;
    const ltclOn112A = Math.min(ltcg112A, remainingLtcl);
    ltcg112A = round2(ltcg112A - ltclOn112A);
    remainingLtcl = round2(remainingLtcl - ltclOn112A);

    const ltclOnOther = Math.min(ltcgOther, remainingLtcl);
    ltcgOther = round2(ltcgOther - ltclOnOther);
    remainingLtcl = round2(remainingLtcl - ltclOnOther);

    // 2. STCL can offset BOTH STCG and LTCG
    let remainingStcl = stclPool;
    const stclOnEq = Math.min(equityStcg, remainingStcl);
    equityStcg = round2(equityStcg - stclOnEq);
    remainingStcl = round2(remainingStcl - stclOnEq);

    const stclOnSlabStcg = Math.min(otherStcgSlab, remainingStcl);
    otherStcgSlab = round2(otherStcgSlab - stclOnSlabStcg);
    remainingStcl = round2(remainingStcl - stclOnSlabStcg);

    const stclOnLtcg112A = Math.min(ltcg112A, remainingStcl);
    ltcg112A = round2(ltcg112A - stclOnLtcg112A);
    remainingStcl = round2(remainingStcl - stclOnLtcg112A);

    const stclOnLtcgOther = Math.min(ltcgOther, remainingStcl);
    ltcgOther = round2(ltcgOther - stclOnLtcgOther);
    remainingStcl = round2(remainingStcl - stclOnLtcgOther);

    const ltcg112AExemptionUsed = Math.min(ltcg112A, 125000);
    const taxableLtcg112A = round2(Math.max(0, ltcg112A - 125000));

    const stcg111ATax = round2(equityStcg * 0.2);
    const ltcgTax = round2((taxableLtcg112A + ltcgOther) * 0.125);
    const vdaTax = round2(vdaGains * 0.3);
    const totalSpecialRateTaxBeforeCess = round2(stcg111ATax + ltcgTax + vdaTax);

    return {
      transactionCount: transactions.length,
      netEquityStcg: equityStcg,
      netSlabStcg: otherStcgSlab,
      netLtcg112ABeforeExemption: ltcg112A,
      ltcg112AExemptionApplied: ltcg112AExemptionUsed,
      netLtcg112ATaxable: taxableLtcg112A,
      netOtherLtcg: ltcgOther,
      vdaGains,
      disallowedVdaLoss,
      fnoBusinessNet: round2(fnoBusinessNet),
      carryForwardStcl: remainingStcl,
      carryForwardLtcl: remainingLtcl,
      stcg111ATax,
      ltcgTax,
      vdaTax,
      totalSpecialRateTaxBeforeCess,
      totalTds194S: round2(totalTds194S),
    };
  }
}
