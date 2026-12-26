/**
 * Shared Zod schemas. Feature schemas live next to the feature
 * (e.g. src/features/authentication/schemas.ts) and are re-exported here.
 */
export * from "@/features/authentication/schemas";
import { z } from "zod";
import { moroccanPhone } from "@/features/authentication/schemas";

export const checkoutSchema = z.object({
  name: z.string().trim().min(2, "Nom requis"),
  phone: moroccanPhone,
  city: z.string().trim().min(1, "Ville requise"),
  district: z.string().trim().min(1, "Quartier requis"),
  address: z.string().trim().min(5, "Adresse détaillée requise"),
  notes: z.string().trim().optional(),
  paymentMethod: z.enum(["cod", "online"]),
});
export type CheckoutValues = z.infer<typeof checkoutSchema>;

export const productUpsertSchema = z.object({
  name: z.string().trim().min(2, "Nom du produit requis"),
  description: z.string().trim(),
  categoryId: z.string().min(1, "Catégorie requise"),
  brand: z.string().trim(),
  priceDh: z.coerce.number().positive("Prix positif requis"),
  compareAtDh: z.coerce.number().optional(),
  image: z.string().trim().optional(),
  specs: z.string().trim().optional(),
});
export type ProductUpsertValues = z.infer<typeof productUpsertSchema>;
