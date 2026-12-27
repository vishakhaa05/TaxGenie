import { GoogleGenAI } from "@google/genai";
import { Env } from "./env.config";

export const genAI = new GoogleGenAI({ apiKey: Env.GEMINI_API_KEY });
export const genAIModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
