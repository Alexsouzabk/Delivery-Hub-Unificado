import { z } from "zod";

const money = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/);
const quantity = z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/);

export const openRegisterSchema = z.object({ openingCash: money });
export const closeRegisterSchema = z.object({ closingCounted: money });
export const cashMovementSchema = z.object({
  kind: z.enum(["supply", "withdrawal"]),
  amount: money,
  description: z.string().trim().min(3).max(300),
});

export const posSaleSchema = z.object({
  saleKey: z.uuid(),
  saleType: z.enum(["onsite", "pickup", "delivery"]),
  customerName: z.string().trim().max(120).default(""),
  customerPhone: z.string().trim().max(40).default(""),
  deliveryAddress: z.string().trim().max(1000).default(""),
  notes: z.string().trim().max(1000).default(""),
  cashReceived: money,
  items: z.array(z.object({
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(50),
    note: z.string().trim().max(500).default(""),
  })).min(1).max(100),
});

export const inventoryMovementSchema = z.object({
  productId: z.uuid(),
  kind: z.enum(["entry", "exit", "adjustment", "loss"]),
  quantity,
  minimumQuantity: quantity,
  reason: z.string().trim().min(3).max(300),
});

export const financialEntrySchema = z.object({
  entryType: z.enum(["receivable", "payable"]),
  title: z.string().trim().min(3).max(160),
  amount: money,
  dueDate: z.union([z.literal(""), z.iso.date()]).default(""),
  notes: z.string().trim().max(1000).default(""),
});

export const settleEntrySchema = z.object({
  entryId: z.uuid(),
  method: z.enum(["cash", "manual"]),
});

export const employeeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(12).max(256),
  roleKey: z.enum(["store_manager", "store_cashier", "store_attendant", "store_kitchen", "store_stockkeeper", "store_finance"]),
});

export const employeeStatusSchema = z.object({
  userId: z.uuid(),
  status: z.enum(["active", "disabled"]),
});
