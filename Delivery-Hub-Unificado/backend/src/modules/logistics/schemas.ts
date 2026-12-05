import { z } from "zod";

const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/);

export const coordinatesSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export const createDeliveryZoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  postalCodePrefixes: z.string().trim().max(500).transform((value) =>
    [...new Set(value.split(/[,\s]+/).map((prefix) => prefix.replace(/\D/g, "").trim()).filter((prefix) => prefix.length >= 1))].slice(0, 20),
  ),
  baseFee: money,
  perKmFee: money,
  maxDistanceKm: z.string().regex(/^\d{1,4}(?:\.\d{1,2})?$/),
  weatherAdjustmentPercent: z.string().regex(/^-?\d{1,3}(?:\.\d{1,2})?$/),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const zoneStatusSchema = z.object({
  zoneId: z.uuid(),
  isActive: z.enum(["true", "false"]).transform((value) => value === "true"),
});
