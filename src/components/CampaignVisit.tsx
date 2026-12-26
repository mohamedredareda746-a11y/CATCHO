"use client";
import { useEffect } from "react";
import { useApp } from "@/components/AppProvider";

/** Records a campaign-link visit (?c=CODE) once per mount; the API sets the attribution cookie. */
export default function CampaignVisit({ code }: { code: string }) {
  const { api } = useApp();
  useEffect(() => { if (code) void api("growth:visit", { code }, "GET").catch(() => {}); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
