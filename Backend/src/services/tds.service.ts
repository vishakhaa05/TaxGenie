import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import TdsRecordModel, { TDS_SECTIONS } from "../models/tds-record.model";
import { getDataDir, isMongoConnected } from "../utils/localStore";
import { upsertTaxProfileService } from "./tax-profile.service";
import { BadRequestException, NotFoundException } from "../utils/app-error";

const TDS_FILE = path.join(getDataDir(), "tds_records.json");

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

export interface CreateTdsRecordInput {
  financialYear?: string;
  quarter?: "Q1" | "Q2" | "Q3" | "Q4";
  section: (typeof TDS_SECTIONS)[number];
  deductorName: string;
  deductorTan?: string;
  grossAmountPaid: number;
  tdsDeducted: number;
  tdsClaimedIn26AS?: number;
  certificateNumber?: string;
  notes?: string;
}

export class TdsService {
  private static formatRecord(r: any) {
    const deducted = Number(r.tdsDeducted || 0);
    const as26 = Number(r.tdsClaimedIn26AS || 0);
    return {
      id: String(r._id || r.id),
      financialYear: r.financialYear || "2026-27",
      quarter: r.quarter || "Q4",
      section: r.section || "192",
      deductorName: r.deductorName,
      deductorTan: r.deductorTan || "",
      grossAmountPaid: Number(r.grossAmountPaid || 0),
      tdsDeducted: deducted,
      tdsClaimedIn26AS: as26,
      variance: round2(deducted - as26),
      certificateNumber: r.certificateNumber || "",
      reconciled: Boolean(r.reconciled),
      notes: r.notes || "",
      createdAt: r.createdAt,
    };
  }

  public static async addRecord(userId: string, input: CreateTdsRecordInput) {
    const tan = String(input.deductorTan || "").trim().toUpperCase();
    if (tan && !/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(tan)) {
      throw new BadRequestException(
        `Invalid TAN format (${tan}). Expected 10-character format e.g. DELA12345B.`,
        "VALIDATION_ERROR"
      );
    }

    const deductorName = String(input.deductorName || "").trim();
    if (!deductorName) {
      throw new BadRequestException("Deductor name is required.", "VALIDATION_ERROR");
    }

    const tdsDeducted = round2(Math.max(0, Number(input.tdsDeducted) || 0));
    const tdsClaimedIn26AS = round2(Math.max(0, Number(input.tdsClaimedIn26AS) || 0));
    const reconciled = Math.abs(tdsDeducted - tdsClaimedIn26AS) <= 1 && tdsDeducted > 0;

    const payload = {
      userId,
      financialYear: input.financialYear || "2026-27",
      quarter: input.quarter || "Q4",
      section: TDS_SECTIONS.includes(input.section) ? input.section : "OTHER",
      deductorName,
      deductorTan: tan,
      grossAmountPaid: round2(Math.max(0, Number(input.grossAmountPaid) || 0)),
      tdsDeducted,
      tdsClaimedIn26AS,
      certificateNumber: String(input.certificateNumber || "").trim(),
      reconciled,
      notes: String(input.notes || "").trim(),
    };

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const created = await (TdsRecordModel as any).create(payload);
      return this.formatRecord(created.toObject());
    }

    const rows = readJsonArr<any>(TDS_FILE);
    const id = crypto.randomBytes(12).toString("hex");
    const now = new Date().toISOString();
    const rec = { _id: id, id, ...payload, createdAt: now, updatedAt: now };
    rows.push(rec);
    writeJsonArr(TDS_FILE, rows);
    return this.formatRecord(rec);
  }

  public static async listRecords(userId: string, financialYear?: string) {
    let rows: any[] = [];
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const query: any = { userId };
      if (financialYear) query.financialYear = financialYear;
      rows = await (TdsRecordModel as any).find(query).sort({ createdAt: -1 }).lean();
    } else {
      rows = readJsonArr<any>(TDS_FILE)
        .filter((r) => String(r.userId) === String(userId))
        .filter((r) => (!financialYear ? true : r.financialYear === financialYear))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return rows.map((r) => this.formatRecord(r));
  }

  public static async deleteRecord(userId: string, recordId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(recordId)) {
        throw new NotFoundException("TDS record not found.", "RESOURCE_NOT_FOUND");
      }
      const deleted = await (TdsRecordModel as any).findOneAndDelete({ _id: recordId, userId });
      if (!deleted) throw new NotFoundException("TDS record not found.", "RESOURCE_NOT_FOUND");
      return true;
    }

    const rows = readJsonArr<any>(TDS_FILE);
    const exists = rows.some((r) => String(r._id || r.id) === String(recordId) && String(r.userId) === String(userId));
    if (!exists) throw new NotFoundException("TDS record not found.", "RESOURCE_NOT_FOUND");
    writeJsonArr(
      TDS_FILE,
      rows.filter((r) => !(String(r._id || r.id) === String(recordId) && String(r.userId) === String(userId)))
    );
    return true;
  }

  public static async getSummary(userId: string, financialYear?: string) {
    const records = await this.listRecords(userId, financialYear);
    const totalGross = round2(records.reduce((s, r) => s + r.grossAmountPaid, 0));
    const totalTdsDeducted = round2(records.reduce((s, r) => s + r.tdsDeducted, 0));
    const total26ASMatched = round2(records.reduce((s, r) => s + r.tdsClaimedIn26AS, 0));
    const variance = round2(totalTdsDeducted - total26ASMatched);
    const reconciledCount = records.filter((r) => r.reconciled).length;
    const unmatchedCount = records.length - reconciledCount;

    return {
      financialYear: financialYear || "ALL",
      recordCount: records.length,
      totalGross,
      totalTdsDeducted,
      total26ASMatched,
      variance,
      reconciledCount,
      unmatchedCount,
      scopeNotice:
        "Individual TDS credit reconciliation vs Form 26AS. Quarterly statutory Form 24Q/26Q deductor return filing requires TRACES / NSDL portal.",
      records,
    };
  }

  public static async syncToTaxProfile(userId: string, financialYear?: string) {
    const summary = await this.getSummary(userId, financialYear);
    const updated = await upsertTaxProfileService(userId, {
      tdsPaid: Math.round(summary.total26ASMatched > 0 ? summary.total26ASMatched : summary.totalTdsDeducted),
    });
    return {
      syncedTdsPaid: updated.tdsPaid,
      profile: updated,
    };
  }
}
