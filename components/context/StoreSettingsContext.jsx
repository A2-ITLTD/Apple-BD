"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { fetchPublicJson } from "@/lib/publicCache";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

const EMPTY_POLICY = {
  shipping: [],
  return: [],
  faq: [],
  privacy: [],
  terms: [],
};

const EMPTY_FOOTER_LINKS = { quickLinks: [], customerService: [] };
const EMPTY_ABOUT = { hero: {}, features: [], stats: [] };

const StoreSettingsContext = createContext({
  storeName: "",
  logoUrl: "",
  footerLogoUrl: "",
  faviconUrl: "",
  footerInfo: { phone: "", email: "", address: "" },
  contactInfo: { phone: "", email: "", address: "" },
  socialLinks: {},
  policyContent: EMPTY_POLICY,
  footerLinks: EMPTY_FOOTER_LINKS,
  footerColumns: [],
  footerBrand: {},
  aboutContent: EMPTY_ABOUT,
});

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState({
    storeName: "",
    logoUrl: "",
    footerLogoUrl: "",
    faviconUrl: "",
    footerInfo: { phone: "", email: "", address: "" },
    contactInfo: { phone: "", email: "", address: "" },
    socialLinks: {},
    policyContent: EMPTY_POLICY,
    footerLinks: EMPTY_FOOTER_LINKS,
    footerColumns: [],
    footerBrand: {},
    aboutContent: EMPTY_ABOUT,
  });

  useEffect(() => {
    const refreshSettings = (force = false) =>
      fetchPublicJson(`${API}/api/admin/top-banner`, { force })
        .then((d) =>
          setSettings({
            storeName: d.storeName || "",
            logoUrl: d.websiteLogo?.url || "",
            footerLogoUrl: d.footerLogo?.url || "",
            faviconUrl: d.websiteFavicon?.url || "",
            footerInfo: d.footerInfo || { phone: "", email: "", address: "" },
            contactInfo: d.contactInfo || { phone: "", email: "", address: "" },
            socialLinks: d.socialLinks || {},
            policyContent: d.policyContent || EMPTY_POLICY,
            footerLinks: d.footerLinks || EMPTY_FOOTER_LINKS,
            footerColumns: Array.isArray(d.footerColumns) ? d.footerColumns : [],
            footerBrand: d.footerBrand || {},
            aboutContent: d.aboutContent || EMPTY_ABOUT,
          }),
        )
        .catch(() => {});

    refreshSettings();
    const onUpdated = () => refreshSettings(true);
    window.addEventListener("store-settings-updated", onUpdated);
    return () =>
      window.removeEventListener("store-settings-updated", onUpdated);
  }, []);

  return (
    <StoreSettingsContext.Provider value={settings}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export function useStoreSettings() {
  return useContext(StoreSettingsContext);
}
