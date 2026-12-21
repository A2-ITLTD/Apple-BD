"use client";

import React, { useState, useEffect } from "react";
import { useLanguage } from "@/components/context/LanguageContext";
import SectionHeader from "./SectionHeader";
import { FeaturedSlider } from "./FeaturedSections";

// Renders a single, individually-placed Featured Row (product carousel) at
// whatever position it's been given in the homepage layout order.
export default function FeaturedRow({ sectionId, initialSection }) {
  const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
  const { t, lang } = useLanguage();
  const hasInitial = initialSection !== undefined;
  const [section, setSection] = useState(hasInitial ? initialSection : null);
  const [loaded, setLoaded] = useState(hasInitial);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/featured/${sectionId}`)
      .then((r) => r.json())
      .then((b) => {
        if (cancelled) return;
        const next = b.section || null;
        setSection((prev) =>
          JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
        );
      })
      .catch(() => {
        if (!cancelled) setSection((prev) => prev ?? null);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [API, sectionId]);

  if (!loaded) {
    return (
      <div aria-hidden="true" className="w-full bg-[#F0F9FF] py-3 sm:py-6 md:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-3 h-7 w-48 rounded bg-gray-200/70 animate-pulse" />
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-[230px] shrink-0 basis-1/2 sm:basis-1/3 lg:basis-1/5 rounded-2xl bg-white/70 animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (!section || !section.products?.length) return null;

  return (
    <div className="w-full bg-[#F0F9FF] py-3 sm:py-6 md:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          title={lang === "bn" ? section.titleBn || section.title : section.title}
          seeMoreHref={
            section.viewAllLink && section.viewAllLink !== "/"
              ? section.viewAllLink
              : undefined
          }
          seeMoreLabel={t("home.view_all")}
        />
        <FeaturedSlider products={section.products} />
      </div>
    </div>
  );
}
