"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormError } from "@/components/ui/feedback";
import { registerSchema, type RegisterValues } from "@/features/authentication/schemas";

export default function RegisterPage() {
  const { t, api, setUser } = useApp();
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: "onBlur",
    defaultValues: { city: "Tanger" },
  });

  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      const d = await api("register", values);
      if (d.pendingConfirmation) { setNotice("Compte créé — confirmez votre e-mail (lien envoyé) puis connectez-vous."); return; }
      setUser(d.user);
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  });

  const field = (id: keyof RegisterValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={!!errors[id]} {...register(id)} {...props} />
      {errors[id] && <p className="text-xs font-semibold text-red-600">{errors[id]?.message as string}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>{t.createAccount}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            <FormError message={error} />
            {notice && <p role="status" className="rounded-xl border border-pine/30 bg-pine/10 px-3 py-2 text-sm font-semibold text-pine">{notice}</p>}
            {field("name", t.name)}
            {field("email", t.email, { type: "email", dir: "ltr" })}
            {field("password", t.password, { type: "password", dir: "ltr", placeholder: "8+ caractères" })}
            <div className="grid grid-cols-2 gap-3">
              {field("phone", t.phone, { placeholder: "0612345678", dir: "ltr" })}
              {field("city", t.city)}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "…" : t.createAccount}
            </Button>
          </form>
          <p className="mt-3 text-center text-sm text-stone-500">
            {t.hasAccount}{" "}
            <Link href="/login" className="font-bold text-pine underline">
              {t.login}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
