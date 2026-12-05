import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const checkoutSchema = z.object({
  checkoutKey: z.uuid(),
  addressId: z.uuid(),
  paymentMethod: z.literal("pix_direct"),
  customerNote: z.string().trim().max(1000).optional().default(""),
  items: z.array(z.object({
    tenantSlug: slug,
    storeSlug: slug,
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(50),
    expectedUnitPrice: z.string().regex(/^\d+(?:\.\d{1,2})?$/),
    expectedDeliveryFee: z.string().regex(/^\d+(?:\.\d{1,2})?$/),
    note: z.string().trim().max(500).optional().default(""),
  })).min(1).max(100),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
