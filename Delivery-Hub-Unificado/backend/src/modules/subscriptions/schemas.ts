import { z } from "zod";

const money = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/);

export const createSubscriptionPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(3).max(60),
  description: z.string().trim().max(500).default(""),
  monthlyFee: money,
  commissionPercent: z.string().regex(/^\d{1,3}(?:\.\d{1,2})?$/).superRefine((value, ctx) => {
    if (Number(value) > 100) ctx.addIssue({ code: "custom", message: "A comissão deve estar entre 0% e 100%." });
  }),
  deliveryFeePercent: z.string().regex(/^\d{1,3}(?:\.\d{1,2})?$/).default("0"),
  usesPlatformCouriers: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  trialDays: z.coerce.number().int().min(0).max(365).default(0),
});

export const assignSubscriptionSchema = z.object({
  tenantId: z.uuid(),
  planId: z.uuid(),
  status: z.enum(["trial", "active", "past_due", "cancelled", "suspended"]),
  periodDays: z.coerce.number().int().min(1).max(366).default(30),
});

export const createPlatformChargeSchema = z.object({
  subscriptionId: z.uuid(),
  type: z.enum(["monthly_fee", "commission", "manual"]),
  amount: money,
  dueDate: z.iso.date(),
  description: z.string().trim().min(3).max(300),
  grossAmount: z.union([z.literal(""), money]).default(""),
});

export const settlePlatformChargeSchema = z.object({
  chargeId: z.uuid(),
  status: z.enum(["paid", "overdue", "cancelled"]),
  externalReference: z.string().trim().max(200).default(""),
});
