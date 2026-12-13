import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import {
  GoogleGenAI,
  Type,
  FunctionDeclaration,
  createUserContent,
  createPartFromFunctionResponse,
} from "@google/genai";
import TransactionModel from "../models/transaction.model";
import AiConversationModel, {
  AiMessageItem,
  AiToolCallRecord,
} from "../models/ai-conversation.model";
import TaxDocumentModel from "../models/tax-document.model";
import {
  findUserById,
  listUserCalculations,
  getDataDir,
  isMongoConnected,
} from "../utils/localStore";
import { Env } from "../config/env.config";
import { RulesService } from "./rules.service";
import { compareRegimes } from "../engine/tax/compare";
import { calculateGst } from "../engine/gst/calculate";
import { getTaxProfileService } from "./tax-profile.service";
import { getStatutoryDeadlines } from "./deadlines.service";
import { NotFoundException } from "../utils/app-error";

const CONVS_FILE = path.join(getDataDir(), "ai_conversations.json");
const DOCS_FILE = path.join(getDataDir(), "tax_documents.json");

const DISCLAIMER_TEXT =
  "Estimates only — TaxGenie AI explains calculations from TaxGenie's rule engine and statutory references. Consult a Chartered Accountant before formal filing.";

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

const TAX_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "calculate_income_tax",
    description:
      "Deterministically calculates Indian Income Tax under both New and Old Tax Regimes using verified versioned tax rules. Always invoke this tool before stating any numeric income tax amount or regime comparison.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        salaryIncome: { type: Type.NUMBER, description: "Annual gross salary income in INR" },
        otherIncome: { type: Type.NUMBER, description: "Other taxable income (interest, rent, freelance) in INR" },
        ageGroup: {
          type: Type.STRING,
          enum: ["below60", "senior", "superSenior"],
          description: "Taxpayer age category",
        },
        taxYear: {
          type: Type.STRING,
          enum: ["2026-27", "2025-26", "2024-25"],
          description: "Financial Year",
        },
        residentialStatus: {
          type: Type.STRING,
          enum: ["resident", "rnor", "nonResident"],
          description: "Residential status for 87A rebate eligibility",
        },
        sec80C: { type: Type.NUMBER, description: "Section 80C deductions in INR (max 1,50,000)" },
        sec80D: { type: Type.NUMBER, description: "Section 80D health insurance premium in INR" },
        sec80CCD1B: { type: Type.NUMBER, description: "Self NPS u/s 80CCD(1B) in INR (max 50,000)" },
        homeLoanInterest: { type: Type.NUMBER, description: "Section 24(b) home loan interest in INR (max 2,00,000)" },
      },
      required: ["salaryIncome"],
    },
  },
  {
    name: "calculate_gst",
    description:
      "Deterministically computes Indian GST breakup (CGST+SGST or IGST) using TaxGenie's exact GST engine.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        amount: { type: Type.NUMBER, description: "Amount in INR" },
        ratePercent: { type: Type.NUMBER, description: "GST slab rate (0, 5, 18, 40, 12, or 28)" },
        mode: { type: Type.STRING, enum: ["exclusive", "inclusive"], description: "Add GST (exclusive) or remove GST (inclusive)" },
        sameState: { type: Type.BOOLEAN, description: "True if seller and buyer are in the same state (CGST+SGST), false for IGST" },
      },
      required: ["amount", "ratePercent"],
    },
  },
  {
    name: "get_tax_deadlines",
    description: "Returns official Indian ITR, Advance Tax, TDS, and GST compliance due dates.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: ["ALL", "ITR", "ADVANCE_TAX", "GST", "TDS"],
          description: "Compliance category filter",
        },
      },
    },
  },
];

async function executeDeterministicTool(
  name: string,
  args: Record<string, any>
): Promise<{ output: any; record: AiToolCallRecord }> {
  if (name === "calculate_income_tax") {
    const taxYear = String(args.taxYear || "2026-27");
    const rules = (await RulesService.getRulesForYear(taxYear)) || (await RulesService.getRulesForYear("2026-27"));
    const ageGroup = (["below60", "senior", "superSenior"].includes(args.ageGroup)
      ? args.ageGroup
      : "below60") as "below60" | "senior" | "superSenior";
    const residentialStatus = (["resident", "rnor", "nonResident"].includes(args.residentialStatus)
      ? args.residentialStatus
      : "resident") as "resident" | "rnor" | "nonResident";

    const result = compareRegimes(
      {
        ageGroup,
        residentialStatus,
        salaryIncome: Math.max(0, Number(args.salaryIncome) || 0),
        otherIncome: Math.max(0, Number(args.otherIncome) || 0),
        taxYear: rules!.taxYear,
        deductions: {
          sec80C: Math.max(0, Number(args.sec80C) || 0),
          sec80D_selfFamily: Math.max(0, Number(args.sec80D) || 0),
          sec80CCD1B: Math.max(0, Number(args.sec80CCD1B) || 0),
          homeLoanInterest: Math.max(0, Number(args.homeLoanInterest) || 0),
        },
      },
      rules!
    );

    const payload = {
      financialYear: rules!.taxYear,
      recommended: result.recommended,
      savings: result.savings,
      breakEvenDeductionsNeededForOld: result.breakEven,
      newRegime: {
        grossIncome: result.newRegime.grossIncome,
        taxableIncome: result.newRegime.taxableIncome,
        rebateApplied: result.newRegime.rebateApplied,
        cess: result.newRegime.cess,
        totalTax: result.newRegime.totalTax,
      },
      oldRegime: {
        grossIncome: result.oldRegime.grossIncome,
        taxableIncome: result.oldRegime.taxableIncome,
        rebateApplied: result.oldRegime.rebateApplied,
        cess: result.oldRegime.cess,
        totalTax: result.oldRegime.totalTax,
        deductionsApplied: result.oldRegime.deductionsApplied,
      },
    };

    return {
      output: payload,
      record: {
        name,
        args,
        summary: `Calculated FY ${rules!.taxYear} tax: New ₹${result.newRegime.totalTax.toLocaleString("en-IN")} vs Old ₹${result.oldRegime.totalTax.toLocaleString("en-IN")} (${result.recommended.toUpperCase()} recommended)`,
      },
    };
  }

  if (name === "calculate_gst") {
    const mode = args.mode === "inclusive" ? "remove" : "add";
    const sameState = args.sameState !== false;
    const rateNum = Number(args.ratePercent) || 18;
    const validRate = ([0, 5, 18, 40].includes(rateNum) ? rateNum : 18) as 0 | 5 | 18 | 40;
    const fyRules = await RulesService.getRulesForYear("2026-27");
    const gstRules = fyRules?.gst || { supportedRates: [0, 5, 18, 40], defaultRate: 18 };
    const result = calculateGst(
      {
        amount: Math.max(0.01, Number(args.amount) || 1000),
        rate: validRate,
        mode,
        sellerState: "Maharashtra",
        buyerState: sameState ? "Maharashtra" : "Karnataka",
      },
      gstRules
    );

    return {
      output: result,
      record: {
        name,
        args,
        summary: `GST (${mode}, ${validRate}%): Base ₹${result.base.toLocaleString("en-IN")}, GST ₹${result.gstAmount.toLocaleString("en-IN")}, Total ₹${result.total.toLocaleString("en-IN")}`,
      },
    };
  }

  if (name === "get_tax_deadlines") {
    const items = getStatutoryDeadlines(args.category);
    return {
      output: { deadlines: items },
      record: {
        name,
        args,
        summary: `Fetched ${items.length} verified statutory deadline(s)`,
      },
    };
  }

  return {
    output: { error: `Unknown tool: ${name}` },
    record: { name, args, summary: `Unknown tool ${name}` },
  };
}

function extractCitations(text: string): string[] {
  const candidates = [
    { rx: /80C\b/i, ref: "Section 80C (Specified Investments & Payments)" },
    { rx: /80CCD\(1B\)/i, ref: "Section 80CCD(1B) (Additional NPS Contribution)" },
    { rx: /80CCD\(2\)/i, ref: "Section 80CCD(2) (Employer NPS Contribution)" },
    { rx: /80D\b/i, ref: "Section 80D (Health Insurance & Preventive Check-up)" },
    { rx: /80E\b/i, ref: "Section 80E (Education Loan Interest)" },
    { rx: /80G\b/i, ref: "Section 80G (Eligible Charitable Donations)" },
    { rx: /87A\b/i, ref: "Section 87A (Tax Rebate & Marginal Relief)" },
    { rx: /10\(13A\)|HRA/i, ref: "Section 10(13A) & Rule 2A (HRA Exemption)" },
    { rx: /24\(b\)|24b|home loan/i, ref: "Section 24(b) (Home Loan Interest)" },
    { rx: /115BAC|new regime/i, ref: "Section 115BAC (New Tax Regime)" },
    { rx: /111A|112A|STCG|LTCG|capital gain/i, ref: "Sections 111A & 112A (Capital Gains)" },
    { rx: /CGST|SGST|IGST|GSTR|ITC|GST\b/i, ref: "CGST/IGST Act 2017 (Sections 16, 37, 39)" },
    { rx: /139\(|ITR|234/i, ref: "Sections 139 & 234 (Return Filing & Interest)" },
  ];
  const found: string[] = [];
  for (const c of candidates) {
    if (c.rx.test(text) && !found.includes(c.ref)) {
      found.push(c.ref);
    }
  }
  return found.slice(0, 5);
}

function parseAmountInINR(text: string): number | null {
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs|\bL\b)/i);
  if (lakhMatch && lakhMatch[1]) {
    return Math.round(parseFloat(lakhMatch[1]) * 100000);
  }
  const croreMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:crore|crores|\bCr\b)/i);
  if (croreMatch && croreMatch[1]) {
    return Math.round(parseFloat(croreMatch[1]) * 10000000);
  }
  const numMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i);
  if (numMatch && numMatch[1]) {
    const n = parseFloat(numMatch[1].replace(/,/g, ""));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  }
  return null;
}

export class AiAdvisorService {
  private static getGenAI() {
    if (process.env.NODE_ENV === "test" && process.env.TEST_LIVE_GEMINI !== "1") {
      return null;
    }
    const apiKey = Env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    try {
      return new GoogleGenAI({ apiKey });
    } catch {
      return null;
    }
  }

  private static async buildUserContext(userId?: string, financialYear = "2026-27") {
    let user: any = null;
    let transactions: any[] = [];
    let taxProfile: any = null;
    let recentCalcs: any[] = [];
    let verifiedDocs: any[] = [];
    let consentGranted = false;

    if (userId) {
      try {
        user = await findUserById(userId);
      } catch {
        user = null;
      }

      try {
        taxProfile = await getTaxProfileService(userId);
        consentGranted = Boolean(taxProfile?.aiDocumentConsent);
      } catch {
        taxProfile = null;
      }

      if (consentGranted) {
        try {
          const calcRes = await listUserCalculations(userId);
          recentCalcs = (calcRes?.calculations || []).slice(0, 3);
        } catch {
          recentCalcs = [];
        }

        try {
          if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
            verifiedDocs = await (TaxDocumentModel as any)
              .find({ userId, status: "completed" })
              .sort({ updatedAt: -1 })
              .limit(5)
              .lean();
          } else {
            verifiedDocs = readJsonArr<any>(DOCS_FILE)
              .filter((d) => String(d.userId) === String(userId) && d.status === "completed")
              .slice(0, 5);
          }
        } catch {
          verifiedDocs = [];
        }

        if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
          try {
            const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            transactions = await TransactionModel.find({
              userId,
              date: { $gte: thirtyDaysAgo },
            })
              .sort({ date: -1 })
              .limit(30);
          } catch {
            transactions = [];
          }
        }
      }
    }

    let totalIncome = 0;
    let totalExpense = 0;
    const categoryTotals: Record<string, number> = {};
    transactions.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === "INCOME") totalIncome += amt;
      else {
        totalExpense += amt;
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + amt;
      }
    });

    return {
      user,
      taxProfile,
      consentGranted,
      recentCalcs,
      verifiedDocs,
      transactions,
      metrics: {
        totalIncome,
        totalExpense,
        netSavings: totalIncome - totalExpense,
        transactionCount: transactions.length,
      },
      categoryTotals,
      financialYear: taxProfile?.financialYear || financialYear,
    };
  }

  public static async listConversations(userId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const docs = await (AiConversationModel as any)
        .find({ userId })
        .sort({ updatedAt: -1 })
        .limit(30)
        .lean();
      return docs.map((d: any) => ({
        id: String(d._id),
        title: d.title,
        financialYear: d.financialYear,
        messageCount: Array.isArray(d.messages) ? d.messages.length : 0,
        tokenUsage: d.tokenUsage || { promptTokens: 0, candidateTokens: 0, totalTokens: 0 },
        updatedAt: d.updatedAt,
        createdAt: d.createdAt,
      }));
    }

    return readJsonArr<any>(CONVS_FILE)
      .filter((c) => String(c.userId) === String(userId))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((d) => ({
        id: String(d._id || d.id),
        title: d.title,
        financialYear: d.financialYear,
        messageCount: Array.isArray(d.messages) ? d.messages.length : 0,
        tokenUsage: d.tokenUsage || { promptTokens: 0, candidateTokens: 0, totalTokens: 0 },
        updatedAt: d.updatedAt,
        createdAt: d.createdAt,
      }));
  }

  public static async createConversation(userId: string, title?: string, financialYear = "2026-27") {
    const cleanTitle = (title || "New Tax Conversation").trim().slice(0, 140) || "New Tax Conversation";
    const now = new Date().toISOString();

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const doc = await (AiConversationModel as any).create({
        userId,
        title: cleanTitle,
        financialYear,
        messages: [],
        tokenUsage: { promptTokens: 0, candidateTokens: 0, totalTokens: 0 },
      });
      return {
        id: String(doc._id),
        title: doc.title,
        financialYear: doc.financialYear,
        messages: [],
        tokenUsage: doc.tokenUsage,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      };
    }

    const convs = readJsonArr<any>(CONVS_FILE);
    const id = crypto.randomBytes(12).toString("hex");
    const created = {
      _id: id,
      id,
      userId: String(userId),
      title: cleanTitle,
      financialYear,
      messages: [],
      tokenUsage: { promptTokens: 0, candidateTokens: 0, totalTokens: 0 },
      createdAt: now,
      updatedAt: now,
    };
    convs.push(created);
    writeJsonArr(CONVS_FILE, convs);
    return created;
  }

  public static async getConversation(userId: string, conversationId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
      }
      const doc = await (AiConversationModel as any)
        .findOne({ _id: conversationId, userId })
        .lean();
      if (!doc) {
        throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
      }
      return {
        id: String(doc._id),
        title: doc.title,
        financialYear: doc.financialYear,
        messages: doc.messages || [],
        tokenUsage: doc.tokenUsage || { promptTokens: 0, candidateTokens: 0, totalTokens: 0 },
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      };
    }

    const found = readJsonArr<any>(CONVS_FILE).find(
      (c) => String(c._id || c.id) === String(conversationId) && String(c.userId) === String(userId)
    );
    if (!found) {
      throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
    }
    return {
      ...found,
      id: String(found._id || found.id),
    };
  }

  public static async deleteConversation(userId: string, conversationId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
      }
      const deleted = await (AiConversationModel as any).findOneAndDelete({
        _id: conversationId,
        userId,
      });
      if (!deleted) {
        throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
      }
      return true;
    }

    const convs = readJsonArr<any>(CONVS_FILE);
    const exists = convs.some(
      (c) => String(c._id || c.id) === String(conversationId) && String(c.userId) === String(userId)
    );
    if (!exists) {
      throw new NotFoundException("Conversation not found.", "CONVERSATION_NOT_FOUND");
    }
    writeJsonArr(
      CONVS_FILE,
      convs.filter((c) => !(String(c._id || c.id) === String(conversationId) && String(c.userId) === String(userId)))
    );
    return true;
  }

  private static async appendConversationTurns(
    userId: string,
    conversationId: string,
    userMsg: AiMessageItem,
    assistantMsg: AiMessageItem,
    tokenDelta: { promptTokens: number; candidateTokens: number; totalTokens: number }
  ) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId) && mongoose.Types.ObjectId.isValid(conversationId)) {
      const doc = await (AiConversationModel as any).findOne({ _id: conversationId, userId });
      if (!doc) return;
      if (doc.messages.length === 0 && userMsg.content) {
        doc.title = userMsg.content.slice(0, 60);
      }
      doc.messages.push(userMsg, assistantMsg);
      doc.tokenUsage = {
        promptTokens: (doc.tokenUsage?.promptTokens || 0) + tokenDelta.promptTokens,
        candidateTokens: (doc.tokenUsage?.candidateTokens || 0) + tokenDelta.candidateTokens,
        totalTokens: (doc.tokenUsage?.totalTokens || 0) + tokenDelta.totalTokens,
      };
      await doc.save();
      return;
    }

    const convs = readJsonArr<any>(CONVS_FILE);
    const idx = convs.findIndex(
      (c) => String(c._id || c.id) === String(conversationId) && String(c.userId) === String(userId)
    );
    if (idx === -1) return;
    const conv = convs[idx]!;
    if ((conv.messages || []).length === 0 && userMsg.content) {
      conv.title = userMsg.content.slice(0, 60);
    }
    conv.messages = [...(conv.messages || []), userMsg, assistantMsg];
    conv.tokenUsage = {
      promptTokens: (conv.tokenUsage?.promptTokens || 0) + tokenDelta.promptTokens,
      candidateTokens: (conv.tokenUsage?.candidateTokens || 0) + tokenDelta.candidateTokens,
      totalTokens: (conv.tokenUsage?.totalTokens || 0) + tokenDelta.totalTokens,
    };
    conv.updatedAt = new Date().toISOString();
    convs[idx] = conv;
    writeJsonArr(CONVS_FILE, convs);
  }

  public static async askYourFinances(
    userId?: string,
    question = "",
    options?: { conversationId?: string; financialYear?: string; includeContext?: boolean }
  ) {
    const ctx = await this.buildUserContext(userId, options?.financialYear || "2026-27");
    let activeConversationId = options?.conversationId;
    let historyMessages: AiMessageItem[] = [];

    if (userId) {
      if (activeConversationId) {
        try {
          const existing = await this.getConversation(userId, activeConversationId);
          historyMessages = (existing.messages || []).slice(-8);
        } catch {
          activeConversationId = undefined;
        }
      }
      if (!activeConversationId && options?.conversationId !== undefined) {
        const created = await this.createConversation(userId, question.slice(0, 60), ctx.financialYear);
        activeConversationId = created.id;
      }
    }

    const consentAllowed = ctx.consentGranted && options?.includeContext !== false;

    const systemInstruction = `
You are TaxGenie AI, a trustworthy Indian Income Tax and GST assistant.
CRITICAL RULES:
1. Never calculate final tax amounts or GST totals using free-form mental math when numeric inputs are available — ALWAYS call the \`calculate_income_tax\` or \`calculate_gst\` tool so TaxGenie's deterministic engine computes exact numbers.
2. Explain technical concepts in clear, plain English with helpful markdown tables when comparing regimes or tax breakups.
3. Explicitly distinguish estimates from verified calculations, state assumptions (e.g., salaried, resident below 60, FY ${ctx.financialYear}), and recommend consulting a Chartered Accountant for complex situations or statutory filing.
4. Never fabricate Income-tax Act section numbers or deduction limits. Cite only real applicable sections (e.g., 80C ₹1.5L, 80D ₹25k/₹50k, 80CCD(1B) ₹50k, 80CCD(2), 10(13A) HRA, 24(b) ₹2L, 87A, 115BAC, CGST Sec 16/37/39).
5. Ask clarifying follow-up questions if key parameters (age category, regime deductions, residential status) are missing instead of assuming eligibility.

USER CONTEXT:
- Consent granted for personal data access: ${consentAllowed ? "YES" : "NO"}
- Active Financial Year: ${ctx.financialYear}
${
  consentAllowed
    ? `- Taxpayer Age Category: ${ctx.taxProfile?.ageCategory || "below60"}, Residential Status: ${ctx.taxProfile?.residentialStatus || "resident"}, Employment: ${ctx.taxProfile?.employmentType || "unspecified"}, TDS Paid: INR ${ctx.taxProfile?.tdsPaid || 0}, Advance Tax: INR ${ctx.taxProfile?.advanceTaxPaid || 0}
- Recent Verified Documents (${ctx.verifiedDocs.length}): ${JSON.stringify(ctx.verifiedDocs.map((d: any) => ({ type: d.documentType, fy: d.financialYear, verifiedFields: d.verifiedFields })))}
- Recent Saved Calculations (${ctx.recentCalcs.length}): ${JSON.stringify(ctx.recentCalcs.map((c: any) => ({ name: c.name, type: c.type, summary: c.summaryText || c.result?.recommended })))}`
    : "- Personal profile/documents NOT shared because AI Document Consent is off."
}
`.trim();

    let answerText = "";
    const executedTools: AiToolCallRecord[] = [];
    const tokenDelta = { promptTokens: 0, candidateTokens: 0, totalTokens: 0 };

    // Attempt live Gemini call with deterministic function calling loop
    try {
      const ai = this.getGenAI();
      if (ai) {
        const contents: any[] = [
          ...historyMessages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
          createUserContent(question),
        ];

        for (let step = 0; step < 3; step++) {
          const response = await ai.models.generateContent({
            model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
            contents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: TAX_TOOL_DECLARATIONS }],
              temperature: 0.2,
            },
          });

          if (response.usageMetadata) {
            tokenDelta.promptTokens += response.usageMetadata.promptTokenCount || 0;
            tokenDelta.candidateTokens += response.usageMetadata.candidatesTokenCount || 0;
            tokenDelta.totalTokens += response.usageMetadata.totalTokenCount || 0;
          }

          const fnCalls = response.functionCalls;
          if (fnCalls && fnCalls.length > 0) {
            // Add model turn containing function calls
            const modelContent = response.candidates?.[0]?.content;
            if (modelContent) contents.push(modelContent);

            const toolParts = [];
            for (const fc of fnCalls) {
              const callName = fc.name || "";
              const callArgs = (fc.args || {}) as Record<string, any>;
              const exec = await executeDeterministicTool(callName, callArgs);
              executedTools.push(exec.record);
              toolParts.push(createPartFromFunctionResponse(fc.id || callName, callName, exec.output));
            }
            contents.push({ role: "user", parts: toolParts });
            continue;
          }

          answerText = response.text || "";
          break;
        }
      }
    } catch (error) {
      console.warn("AI Advisor Gemini tool-calling fallback activated:", error);
    }

    // Deterministic Engine-Backed Fallback (used when API key missing / rate-limited / offline)
    if (!answerText || answerText.trim().length < 10) {
      const qLower = question.toLowerCase();
      const parsedAmt = parseAmountInINR(question);

      if (
        parsedAmt &&
        (qLower.includes("gst") || qLower.includes("cgst") || qLower.includes("igst"))
      ) {
        const rateMatch = question.match(/\b(0|5|18|40)\s*%/);
        const ratePercent = rateMatch && rateMatch[1] ? Number(rateMatch[1]) : 18;
        const mode = qLower.includes("remove") || qLower.includes("inclusive") ? "inclusive" : "exclusive";
        const exec = await executeDeterministicTool("calculate_gst", {
          amount: parsedAmt,
          ratePercent,
          mode,
          sameState: !qLower.includes("inter") && !qLower.includes("igst"),
        });
        executedTools.push(exec.record);
        const r = exec.output;
        answerText =
          `### GST Calculation (${ratePercent}% — ${mode === "inclusive" ? "GST Inclusive" : "GST Exclusive"})\n\n` +
          `| Component | Amount (INR) |\n|---|---|\n` +
          `| Base Taxable Value | ₹${r.base.toLocaleString("en-IN")} |\n` +
          `| Total GST (${ratePercent}%) | ₹${r.gstAmount.toLocaleString("en-IN")} |\n` +
          `| Final Invoice Value | ₹${r.total.toLocaleString("en-IN")} |\n\n` +
          `*Computed by TaxGenie's deterministic GST engine (Section 15 CGST Act).*`;
      } else if (
        parsedAmt &&
        (qLower.includes("tax") ||
          qLower.includes("salary") ||
          qLower.includes("earn") ||
          qLower.includes("income") ||
          qLower.includes("regime"))
      ) {
        const exec = await executeDeterministicTool("calculate_income_tax", {
          salaryIncome: parsedAmt,
          ageGroup: ctx.taxProfile?.ageCategory || "below60",
          taxYear: ctx.financialYear,
          residentialStatus: ctx.taxProfile?.residentialStatus || "resident",
        });
        executedTools.push(exec.record);
        const r = exec.output;
        answerText =
          `### Income Tax Estimate for ₹${parsedAmt.toLocaleString("en-IN")} (FY ${r.financialYear})\n\n` +
          `| Metric | New Regime (u/s 115BAC) | Old Regime |\n|---|---|---|\n` +
          `| Gross Income | ₹${r.newRegime.grossIncome.toLocaleString("en-IN")} | ₹${r.oldRegime.grossIncome.toLocaleString("en-IN")} |\n` +
          `| Taxable Income | ₹${r.newRegime.taxableIncome.toLocaleString("en-IN")} | ₹${r.oldRegime.taxableIncome.toLocaleString("en-IN")} |\n` +
          `| Section 87A Rebate | ₹${r.newRegime.rebateApplied.toLocaleString("en-IN")} | ₹${r.oldRegime.rebateApplied.toLocaleString("en-IN")} |\n` +
          `| Total Tax (incl. 4% Cess) | **₹${r.newRegime.totalTax.toLocaleString("en-IN")}** | **₹${r.oldRegime.totalTax.toLocaleString("en-IN")}** |\n\n` +
          `**Recommendation**: ${
            r.recommended === "new"
              ? `The **New Regime** saves you **₹${r.savings.toLocaleString("en-IN")}** assuming salaried status without additional Old Regime deductions.`
              : r.recommended === "old"
              ? `The **Old Regime** saves you **₹${r.savings.toLocaleString("en-IN")}**.`
              : `Both regimes result in identical tax.`
          }` +
          (r.breakEvenDeductionsNeededForOld
            ? `\n\n**Break-even Note**: You would need more than **₹${r.breakEvenDeductionsNeededForOld.toLocaleString("en-IN")}** in eligible Old Regime deductions (80C, 80D, HRA, 24b) for the Old Regime to match New Regime tax.`
            : "") +
          `\n\nDo you have Section 80C investments, health insurance (80D), HRA, or home loan interest to refine this estimate?`;
      } else if (qLower.includes("deadline") || qLower.includes("due date") || qLower.includes("last date")) {
        const exec = await executeDeterministicTool("get_tax_deadlines", { category: "ALL" });
        executedTools.push(exec.record);
        const rows = exec.output.deadlines
          .slice(0, 6)
          .map((d: any) => `- **${d.title}** (${d.category}): **${d.dueDate}** — *${d.reference}*`)
          .join("\n");
        answerText = `### Upcoming & Recurring Indian Tax Deadlines\n\n${rows}\n\nCheck the **Tax Calendar** page for the complete schedule.`;
      } else if (qLower.includes("80c") || (qLower.includes("reduce") && qLower.includes("tax"))) {
        answerText =
          `### Reducing Tax Legally Under Section 80C & Beyond\n\n` +
          `Under the **Old Tax Regime**, **Section 80C** provides up to **₹1,50,000** deduction via ELSS Mutual Funds, PPF, EPF, Term Life Insurance, NSC, and Housing Loan principal.\n\n` +
          `Additional deductions include **Section 80CCD(1B)** (up to ₹50,000 in NPS), **Section 80D** (₹25,000–₹50,000 health insurance), **Section 10(13A)** (HRA), and **Section 24(b)** (₹2,00,000 self-occupied home loan interest).\n\n` +
          `Under the **New Tax Regime (u/s 115BAC)**, salaried taxpayers automatically receive a **₹75,000 Standard Deduction** and employer NPS contribution u/s **80CCD(2)** (up to 14% of salary).`;
      } else if (qLower.includes("old vs new") || qLower.includes("which regime") || qLower.includes("compare")) {
        answerText =
          `### Old vs New Tax Regime Comparison\n\n` +
          `| Feature | New Regime (u/s 115BAC) | Old Regime |\n|---|---|---|\n` +
          `| Standard Deduction (Salaried) | ₹75,000 | ₹50,000 |\n` +
          `| 87A Zero-Tax Threshold (FY 2026-27) | ₹12,00,000 taxable income | ₹5,00,000 taxable income |\n` +
          `| 80C / 80D / HRA / 24(b) | Not allowed | Allowed within statutory caps |\n` +
          `| Employer NPS (80CCD(2)) | Up to 14% of salary | Up to 10% of salary |\n\n` +
          `Share your annual salary or open the **Tax Optimiser** to run exact numbers for your profile.`;
      } else if (qLower.includes("hra") || qLower.includes("rent")) {
        answerText =
          `### House Rent Allowance (HRA) — Section 10(13A)\n\n` +
          `Available only under the **Old Tax Regime** for salaried employees receiving HRA and paying rent. Exemption equals the **minimum** of:\n` +
          `1. Actual HRA received\n` +
          `2. 50% of (Basic + DA) in Metro cities (Delhi, Mumbai, Kolkata, Chennai) or 40% in Non-Metro cities\n` +
          `3. Actual rent paid minus 10% of (Basic + DA)`;
      } else if (qLower.includes("80d") || qLower.includes("health") || qLower.includes("insurance")) {
        answerText =
          `### Section 80D — Health Insurance Deduction (Old Regime)\n\n` +
          `- **Self, Spouse & Children**: Up to **₹25,000** (or **₹50,000** if senior citizen aged 60+)\n` +
          `- **Parents**: Additional **₹25,000** (or **₹50,000** if parents are senior citizens 60+)\n` +
          `- Includes up to **₹5,000** preventive health check-up within the cap.`;
      } else if (qLower.includes("ltcg") || qLower.includes("stcg") || qLower.includes("capital gain")) {
        answerText =
          `### Capital Gains Taxation (LTCG vs STCG)\n\n` +
          `- **Listed Equity / Equity Mutual Funds (> 12 months holding = LTCG u/s 112A)**: Taxed at **12.5%** above an annual exemption of **₹1,25,000**.\n` +
          `- **Listed Equity / Equity Mutual Funds (≤ 12 months = STCG u/s 111A)**: Taxed at **20%**.\n` +
          `- **Real Estate / Property**: > 24 months qualifies as LTCG (12.5% without indexation; pre-July 2024 acquisitions may opt for 20% with indexation where eligible).\n` +
          `- **Virtual Digital Assets (Crypto, u/s 115BBH)**: Flat **30%** tax + **1% TDS u/s 194S** without expense deductions other than cost of acquisition.`;
      } else if (qLower.includes("itc") || qLower.includes("input tax credit") || qLower.includes("gst")) {
        answerText =
          `### GST & Input Tax Credit (ITC) — Section 16 CGST Act\n\n` +
          `- **Standard GST Slabs**: **0%**, **5%**, **18%**, and **40%** (plus legacy 12%/28% where applicable).\n` +
          `- **Intra-state supply** splits equally into **CGST + SGST**; **Inter-state supply** charges **IGST**.\n` +
          `- **ITC Eligibility**: Registered buyers can claim Input Tax Credit on business purchases only when holding a valid tax invoice, goods/services are received, supplier has filed GSTR-1/3B, and the invoice reflects in **GSTR-2B**.`;
      } else {
        answerText =
          `### TaxGenie AI Guidance for "${question}"\n\n` +
          `I can run deterministic **Income Tax comparisons** (FY 2026-27, FY 2025-26, FY 2024-25), **GST calculations**, or check **compliance due dates**.\n\n` +
          `Try asking something specific with numbers — for example:\n` +
          `- *"How much tax will I pay on a ₹15 lakh salary?"*\n` +
          `- *"Compare Old vs New regime for ₹18 lakh income with ₹1.5L 80C"*\n` +
          `- *"Calculate 18% GST on ₹50,000 inter-state"*`;
      }
    }

    const citations = extractCitations(`${question}\n${answerText}`);

    if (userId && activeConversationId) {
      const userMsg: AiMessageItem = {
        id: crypto.randomBytes(8).toString("hex"),
        role: "user",
        content: question,
        createdAt: new Date(),
      };
      const assistantMsg: AiMessageItem = {
        id: crypto.randomBytes(8).toString("hex"),
        role: "assistant",
        content: answerText,
        citations,
        toolCalls: executedTools,
        isEstimate: true,
        createdAt: new Date(),
      };
      await this.appendConversationTurns(userId, activeConversationId, userMsg, assistantMsg, tokenDelta);
    }

    return {
      conversationId: activeConversationId || null,
      answer: answerText,
      citations,
      toolCalls: executedTools,
      isEstimate: true,
      consentUsed: consentAllowed,
      tokenUsage: tokenDelta,
      disclaimer: DISCLAIMER_TEXT,
      metrics: ctx.metrics,
    };
  }

  public static async analyzeSavingsAndInvestments(
    userId?: string,
    input: {
      monthlyIncome: number;
      fixedExpenses: number;
      existingSavings: number;
      riskAppetite?: "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
      goal?: string;
    } = { monthlyIncome: 100000, fixedExpenses: 45000, existingSavings: 150000 }
  ) {
    const risk = input.riskAppetite || "MODERATE";
    const disposableIncome = Math.max(0, input.monthlyIncome - input.fixedExpenses);
    const emergencyFundTarget = input.fixedExpenses * 6;
    const emergencyFundDeficit = Math.max(0, emergencyFundTarget - input.existingSavings);

    let allocation = { emergencyOrFd: 30, debtOrGovt: 30, equity: 30, goldOrLiquid: 10 };
    if (risk === "CONSERVATIVE") {
      allocation = { emergencyOrFd: 40, debtOrGovt: 40, equity: 10, goldOrLiquid: 10 };
    } else if (risk === "AGGRESSIVE") {
      allocation = { emergencyOrFd: 20, debtOrGovt: 15, equity: 55, goldOrLiquid: 10 };
    }

    const recommendedMonthlySavings = Math.round(disposableIncome * 0.5);

    return {
      monthlyIncome: input.monthlyIncome,
      fixedExpenses: input.fixedExpenses,
      disposableIncome,
      recommendedMonthlySavings,
      emergencyFund: {
        target6Months: emergencyFundTarget,
        currentSavings: input.existingSavings,
        deficit: emergencyFundDeficit,
        monthsCovered:
          input.fixedExpenses > 0 ? (input.existingSavings / input.fixedExpenses).toFixed(1) : "6+",
      },
      suggestedAssetAllocation: {
        riskProfile: risk,
        breakdownPercent: allocation,
        monthlyAllocationAmount: {
          emergencyOrFd: (recommendedMonthlySavings * allocation.emergencyOrFd) / 100,
          debtOrGovt: (recommendedMonthlySavings * allocation.debtOrGovt) / 100,
          equity: (recommendedMonthlySavings * allocation.equity) / 100,
          goldOrLiquid: (recommendedMonthlySavings * allocation.goldOrLiquid) / 100,
        },
      },
      disclaimer:
        "TaxGenie AI guidance is for educational purposes only and does not constitute licensed SEBI financial advice.",
    };
  }

  public static async detectSpendingAnomalies(userId?: string) {
    if (!userId || !isMongoConnected() || !mongoose.Types.ObjectId.isValid(userId)) {
      return { anomalyCount: 0, anomalies: [] };
    }

    try {
      const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      const transactions = await TransactionModel.find({
        userId,
        type: "EXPENSE",
        date: { $gte: sixtyDaysAgo },
      });

      const anomalies: Array<{ title: string; category: string; amount: number; reason: string }> = [];
      const categoryAmounts: Record<string, number[]> = {};

      transactions.forEach((t) => {
        const amt = Number(t.amount) || 0;
        if (!categoryAmounts[t.category]) categoryAmounts[t.category] = [];
        categoryAmounts[t.category]!.push(amt);
      });

      transactions.forEach((t) => {
        const amt = Number(t.amount) || 0;
        const catAmts = categoryAmounts[t.category] || [];
        const avg = catAmts.reduce((a, b) => a + b, 0) / (catAmts.length || 1);

        if (amt > avg * 2.5 && amt > 2000) {
          anomalies.push({
            title: t.title,
            category: t.category,
            amount: amt,
            reason: `Higher than typical spending in ${t.category} (avg: INR ${Math.round(avg)})`,
          });
        }
      });

      return { anomalyCount: anomalies.length, anomalies: anomalies.slice(0, 10) };
    } catch {
      return { anomalyCount: 0, anomalies: [] };
    }
  }
}
