import { Request, Response, NextFunction } from "express";
import { AiAdvisorService } from "../services/ai-advisor.service";

export class AiAdvisorController {
  public static async askChat(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?._id || req.user?.id;
      const { question, conversationId, financialYear, includeContext } = req.body;

      if (!question || typeof question !== "string" || !question.trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Please provide a valid question for TaxGenie AI." });
      }

      const result = await AiAdvisorService.askYourFinances(userId ? String(userId) : undefined, question.trim(), {
        conversationId,
        financialYear,
        includeContext,
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }

  public static async streamChat(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?._id || req.user?.id;
      const { question, conversationId, financialYear, includeContext } = req.body;

      if (!question || typeof question !== "string" || !question.trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Please provide a valid question for TaxGenie AI." });
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const result = await AiAdvisorService.askYourFinances(userId ? String(userId) : undefined, question.trim(), {
        conversationId,
        financialYear,
        includeContext,
      });

      const words = result.answer.split(/(?<=\s)/);
      const chunkSize = 6;
      for (let i = 0; i < words.length; i += chunkSize) {
        const piece = words.slice(i, i + chunkSize).join("");
        res.write(`data: ${JSON.stringify({ type: "chunk", text: piece })}\n\n`);
      }

      res.write(
        `data: ${JSON.stringify({
          type: "done",
          conversationId: result.conversationId,
          citations: result.citations,
          toolCalls: result.toolCalls,
          isEstimate: result.isEstimate,
          consentUsed: result.consentUsed,
          tokenUsage: result.tokenUsage,
          disclaimer: result.disclaimer,
          metrics: result.metrics,
        })}\n\n`
      );
      return res.end();
    } catch (error) {
      next(error);
    }
  }

  public static async listConversations(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const conversations = await AiAdvisorService.listConversations(userId);
      return res.status(200).json({ success: true, data: conversations });
    } catch (error) {
      next(error);
    }
  }

  public static async createConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const { title, financialYear } = req.body || {};
      const conv = await AiAdvisorService.createConversation(userId, title, financialYear);
      return res.status(201).json({ success: true, data: conv });
    } catch (error) {
      next(error);
    }
  }

  public static async getConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const conv = await AiAdvisorService.getConversation(userId, String(req.params.id));
      return res.status(200).json({ success: true, data: conv });
    } catch (error) {
      next(error);
    }
  }

  public static async deleteConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      await AiAdvisorService.deleteConversation(userId, String(req.params.id));
      return res.status(200).json({ success: true, message: "Conversation deleted." });
    } catch (error) {
      next(error);
    }
  }

  public static async getSavingsAdvice(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?._id || req.user?.id;
      const { monthlyIncome, fixedExpenses, existingSavings, riskAppetite, goal } = req.body;

      const advice = await AiAdvisorService.analyzeSavingsAndInvestments(
        userId ? String(userId) : undefined,
        {
          monthlyIncome: Number(monthlyIncome) || 0,
          fixedExpenses: Number(fixedExpenses) || 0,
          existingSavings: Number(existingSavings) || 0,
          riskAppetite,
          goal,
        }
      );

      return res.status(200).json({ success: true, advice });
    } catch (error) {
      next(error);
    }
  }

  public static async getAnomalies(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?._id || req.user?.id;
      const result = await AiAdvisorService.detectSpendingAnomalies(userId ? String(userId) : undefined);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }
}
