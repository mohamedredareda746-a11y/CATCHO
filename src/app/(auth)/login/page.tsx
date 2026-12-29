"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useApp } from "@/components/AppProvider";

const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "catch1234";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormError } from "@/components/ui/feedback";
import { loginSchema, type LoginValues } from "@/features/authentication/schemas";

export default function LoginPage() {
  const { t, api, setUser } = useApp();
  const router = useRouter();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), mode: "onBlur" });

  const go = (u: { role: string }) => router.push(u.role === "admin" ? "/admin" : u.role === "merchant" ? "/merchant" : "/");
  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      const d = await api("login", values);
      setUser(d.user);
      go(d.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.invalidLogin);
    }
  });
  // Demo one-click accounts: the password comes from the (public, demo-only)
  // NEXT_PUBLIC_DEMO_PASSWORD set for the environment; catch1234 is the default.
  const demo = async (email: string) => {
    setError("");
    try {
      const d = await api("login", { email, password: DEMO_PASSWORD });
      setUser(d.user);
      go(d.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>{t.welcomeBack}</CardTitle>
          <p className="text-sm text-stone-500">{t.loginSubtitle}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            <FormError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="email">{t.email}</Label>
              <Input id="email" type="email" dir="ltr" placeholder="you@example.ma" aria-invalid={!!errors.email} {...register("email")} />
              {errors.email && <p className="text-xs font-semibold text-red-600">{errors.email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">{t.password}</Label>
              <Input id="password" type="password" dir="ltr" aria-invalid={!!errors.password} {...register("password")} />
              {errors.password && <p className="text-xs font-semibold text-red-600">{errors.password.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "…" : t.login}
            </Button>
          </form>
          <p className="mt-3 text-center text-sm text-stone-500">
            {t.noAccount}{" "}
            <Link href="/register" className="font-bold text-pine underline">
              {t.register}
            </Link>
          </p>
          <div className="mt-6 border-t border-line pt-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
              {t.demoAccountsHint}
            </p>
            <div className="mt-2 grid gap-2">
              <Button variant="secondary" onClick={() => demo("client@catch-demo.ma")}>👤 {t.demoCustomer}</Button>
              <Button variant="secondary" onClick={() => demo("owner0@catch-demo.ma")}>🏪 {t.demoMerchant}</Button>
              <Button onClick={() => demo("admin@catch.ma")}>🛡️ {t.demoAdmin}</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
