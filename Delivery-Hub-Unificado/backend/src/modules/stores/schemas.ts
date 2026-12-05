import { z } from "zod";

const currency = z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, "Informe um valor válido");
const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null);

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(2, "Informe o nome da loja").max(120),
  storeSlug: z.string().trim().toLowerCase().min(3).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use letras minúsculas, números e hífens"),
  description: z.string().trim().max(500),
  phone: optionalText(40),
  address: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state: z.string().trim().max(80),
  postalCode: z.string().trim().max(20),
  latitude: z.union([z.literal(""), z.string().trim().regex(/^[-+]?(?:[0-9]{1,2}(?:\.[0-9]{1,6})?|90(?:\.0{1,6})?)$/)]).optional(),
  longitude: z.union([z.literal(""), z.string().trim().regex(/^[-+]?(?:[0-9]{1,3}(?:\.[0-9]{1,6})?|180(?:\.0{1,6})?)$/)]).optional(),
  defaultCourierEarning: currency.optional().transform((value) => value ?? "0.00"),
  deliveryFee: currency,
  minimumOrderAmount: currency,
  estimatedDeliveryMinutes: z.coerce.number().int().min(1).max(999).transform(String),
  acceptingOrders: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const storeReviewSchema = z.object({
  storeId: z.uuid(),
  status: z.enum(["approved", "suspended"]),
});

export const storeCategoriesSchema = z.object({
  categoryIds: z.array(z.uuid()).max(50),
});

export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;
