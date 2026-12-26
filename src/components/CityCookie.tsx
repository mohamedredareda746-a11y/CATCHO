"use client";
import { useEffect } from "react";

/** Persists the shopper's chosen city (location-aware discovery) for 1 year. */
export function CityCookie({ city }: { city?: string }) {
  useEffect(() => {
    if (city) document.cookie = "catch_city=" + encodeURIComponent(city) + "; path=/; max-age=31536000";
  }, [city]);
  return null;
}
