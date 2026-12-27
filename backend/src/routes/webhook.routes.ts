import express, { Router } from "express";
import { clerkWebhookController } from "../controllers/webhook.controller";

const webhookRoutes = Router();

// Clerk webhooks must receive the raw body for Svix signature verification
webhookRoutes.post(
  "/clerk",
  express.raw({ type: "application/json" }),
  clerkWebhookController
);

export default webhookRoutes;
