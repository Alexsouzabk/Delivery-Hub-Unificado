import { z } from "zod";

const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/);

export const createCourierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  phone: z.string().trim().min(8).max(40),
  password: z.string().min(12).max(256),
  type: z.enum(["own", "third_party"]),
});

export const courierAccountStatusSchema = z.object({
  courierId: z.uuid(),
  status: z.enum(["active", "disabled"]),
});

export const courierDocumentSchema = z.object({
  documentType: z.enum(["identity", "driver_license", "vehicle"]),
  documentReference: z.string().trim().min(2).max(200),
  expiresAt: z.union([z.literal(""), z.iso.date()]).default(""),
}).superRefine((value, ctx) => {
  if ((value.documentType === "driver_license" || value.documentType === "vehicle") && !value.expiresAt) {
    ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Informe a validade deste documento." });
  }
});

export const reviewCourierDocumentSchema = z.object({
  documentId: z.uuid(),
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().max(500).default(""),
}).superRefine((value, ctx) => {
  if (value.status === "rejected" && value.reviewNote.length < 3) {
    ctx.addIssue({ code: "custom", path: ["reviewNote"], message: "Informe o motivo da rejeição." });
  }
});

export const courierAvailabilitySchema = z.object({
  isOnline: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const dispatchDeliverySchema = z.object({
  targetType: z.enum(["order", "pos_sale"]),
  targetId: z.uuid(),
  courierId: z.uuid(),
});

export const cancelDeliveryJobSchema = z.object({
  jobId: z.uuid(),
});

export const courierJobActionSchema = z.object({
  jobId: z.uuid(),
  action: z.enum(["accept", "decline", "pickup", "transit", "deliver"]),
  confirmationCode: z.string().trim().refine((value) => value === "" || /^\d{5}$/.test(value)).default(""),
  recipientName: z.string().trim().min(2).max(120).default(""),
});
