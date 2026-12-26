import { z } from "zod";

/** Moroccan phone: 06/07 followed by 8 digits, optional +212 prefix. */
export const moroccanPhone = z
  .string()
  .trim()
  .regex(/^(\+212|0)(6|7)[0-9]{8}$/, "Numéro marocain invalide (ex: 0612345678)");

export const loginSchema = z.object({
  email: z.string().trim().email("E-mail invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nom trop court"),
  email: z.string().trim().email("E-mail invalide"),
  password: z.string().min(6, "6 caractères minimum"),
  phone: moroccanPhone.optional().or(z.literal("")),
  city: z.string().trim().min(1, "Ville requise").default("Tanger"),
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const merchantApplicationSchema = z.object({
  name: z.string().trim().min(2, "Nom de l'entreprise requis"),
  type: z.enum(["physical_store", "online_brand", "manufacturer", "authorized_distributor", "producer_creator"]),
  category: z.string().trim(),
  description: z.string().trim(),
  city: z.string().trim().min(1, "Ville requise"),
  district: z.string().trim(),
  address: z.string().trim(),
  phone: moroccanPhone,
  openingHours: z.string().trim(),
  returnPolicy: z.string().trim(),
  deliveryMethods: z.array(z.enum(["pickup", "merchant_delivery", "courier", "third_party"])).min(1, "Choisissez au moins un mode de remise"),
});
export type MerchantApplicationValues = z.infer<typeof merchantApplicationSchema>;
