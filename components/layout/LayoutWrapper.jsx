"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import CountdownTimer from "@/components/ui/CountdownTimer";
import Script from "next/script";
import Navbar from "@/components/layout/Navbar";
import MegaMenuNavbar from "@/components/layout/MegaMenuNavbar";
import Footer from "@/components/layout/Footer";
import TypographicHero from "@/components/home/TypographicHero";
import { StoreSettingsProvider, useStoreSettings } from "@/components/context/StoreSettingsContext";
import FaviconManager from "@/components/layout/FaviconManager";
import MessengerFloat from "@/components/ui/MessengerFloat";
import { fetchPublicJson } from "@/lib/publicCache";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

// ── Tracking Scripts Component ──────────────────────────────────────────────
function TrackingScripts() {
  const [config, setConfig] = useState(null);
  const pathname = usePathname();
  const skipNextPageview = useRef(true);

  useEffect(() => {
    fetchPublicJson(`${API}/api/admin/tracking-config`)
      .then(setConfig)
      .catch(() => {});
  }, []);

  // Next.js client-side navigation never reloads the page, so each vendor's
  // init snippet (whether wired up here or pasted by hand into the Code
  // Snippet header/body/footer boxes) only ever fires its first pageview
  // once per browser session. Without this, every route change after that
  // is invisible to analytics — only click-triggered events (which call
  // fbq()/gtag() fresh each time) keep tracking correctly. Checking the
  // global objects directly (not the addon config) covers both sources.
  // Skip the first run since the init snippets already cover that pageview.
  useEffect(() => {
    if (skipNextPageview.current) {
      skipNextPageview.current = false;
      return;
    }
    if (typeof window.gtag === "function") {
      window.gtag("event", "page_view", { page_path: pathname });
    }
    if (typeof window.fbq === "function") {
      window.fbq("track", "PageView");
    }
    if (typeof window.ttq?.page === "function") {
      window.ttq.page();
    }
  }, [pathname]);

  if (!config) return null;

  return (
    <>
      {/* Google Tag Manager */}
      {config.googleTagManager?.containerId && (
        <>
          <Script
            id="gtm-script"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${config.googleTagManager.containerId}');`,
            }}
          />
        </>
      )}

      {/* Google Analytics 4 */}
      {config.googleAnalytics4?.measurementId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${config.googleAnalytics4.measurementId}`}
            strategy="afterInteractive"
          />
          <Script
            id="ga4-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${config.googleAnalytics4.measurementId}');`,
            }}
          />
        </>
      )}

      {/* Facebook Pixel */}
      {config.facebookPixel?.pixelId &&
        config.facebookPixel?.browserSideTracking && (
          <Script
            id="facebook-pixel"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${config.facebookPixel.pixelId}');fbq('track','PageView');`,
            }}
          />
        )}

      {/* TikTok Pixel */}
      {config.tiktokPixel?.pixelId && (
        <Script
          id="tiktok-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=i,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript",o.async=!0,o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${config.tiktokPixel.pixelId}');ttq.page();}(window,document,'ttq');`,
          }}
        />
      )}

      {/* Google AdSense — loads whenever active, enabling both Auto Ads and in-page AdSlot components */}
      {config.googleAdsense?.publisherId && (
        <Script
          id="google-adsense"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${config.googleAdsense.publisherId}`}
          strategy="afterInteractive"
          crossOrigin="anonymous"
        />
      )}
    </>
  );
}
// ────────────────────────────────────────────────────────────────────────────

// dangerouslySetInnerHTML does NOT execute <script> tags.
// This helper recreates each script node so the browser runs it (needed for AdSense).
function activateScripts(container) {
  const scripts = container.querySelectorAll("script");
  scripts.forEach((old) => {
    const fresh = document.createElement("script");
    Array.from(old.attributes).forEach((a) =>
      fresh.setAttribute(a.name, a.value),
    );
    fresh.textContent = old.textContent;
    old.parentNode.replaceChild(fresh, old);
  });
}

function AdBanner({ html }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) activateScripts(ref.current);
  }, [html]);

  return (
    <div className="w-full bg-white border-b border-gray-100">
      {/* max-w-6xl on desktop, full-width on mobile */}
      <div className="w-full max-w-6xl mx-auto">
        <div
          ref={ref}
          className="w-full min-h-12.5 flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}

function TopBanner() {
  const [html, setHtml] = useState(null); // null = loading
  const [cfg, setCfg] = useState({});

  useEffect(() => {
    fetchPublicJson(`${API}/api/admin/top-banner`)
      .then((d) => {
        if (d.enabled) {
          setHtml(d.html || "");
          setCfg(d.config || {});
        } else {
          setHtml("");
        }
      })
      .catch(() => setHtml(""));
  }, []);

  if (html === null) return null;
  if (html) return <AdBanner html={html} />;

  if (cfg && (cfg.imageUrl || cfg.text)) {
    const style = {
      backgroundColor: cfg.bgColor || "transparent",
      height: cfg.height || "50px",
    };
    const content = cfg.imageUrl ? (
      <img
        src={cfg.imageUrl}
        alt="banner"
        style={{ maxHeight: "100%", maxWidth: "100%" }}
      />
    ) : (
      <span className="text-sm font-medium">{cfg.text}</span>
    );
    const inner = (
      <div
        className="w-full h-full flex items-center justify-center"
        style={style}
      >
        {content}
      </div>
    );
    return cfg.linkUrl ? (
      <a
        href={cfg.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full border-b border-gray-100"
      >
        {inner}
      </a>
    ) : (
      <div className="w-full border-b border-gray-100">{inner}</div>
    );
  }

  return null;
}

function MaintenanceLogo() {
  const { logoUrl, storeName } = useStoreSettings();
  return (
    <div className="mx-auto flex items-center justify-center">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={storeName || "Apple BD"}
          className="h-14 w-auto max-w-[180px] object-contain"
        />
      ) : (
        <span className="text-xl font-bold tracking-tight text-gray-900">
          {storeName || "Apple BD"}
        </span>
      )}
    </div>
  );
}

export default function LayoutWrapper({ children }) {
  const pathname = usePathname() || "";
  const isDashboard = pathname.startsWith("/dashboard");
  const hideNav =
    isDashboard ||
    (pathname.startsWith("/user/orders/") && pathname.endsWith("/invoice"));

  const [maintenance, setMaintenance] = React.useState(null);

  const checkMaintenance = React.useCallback(() => {
    if (isDashboard) return;
    const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
    fetch(`${API}/api/maintenance`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setMaintenance(d);
      })
      .catch(() => {});
  }, [isDashboard]);

  React.useEffect(() => {
    checkMaintenance();
  }, [checkMaintenance, pathname]);

  // Lightweight storefront IP & time-spent tracker (skips admin dashboard)
  React.useEffect(() => {
    if (isDashboard) return;
    const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
    fetch(`${API}/api/track-visit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname, action: "visit" }),
    }).catch(() => {});

    const iv = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetch(`${API}/api/track-visit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: pathname, seconds: 30, action: "heartbeat" }),
        }).catch(() => {});
      }
    }, 30_000);
    return () => clearInterval(iv);
  }, [isDashboard, pathname]);

  // On the homepage the hero banner slides up behind the navbar, so the
  // glassy navbar floats over the banner image (no solid border/backdrop).
  const isHome = pathname === "/";

  if (!isDashboard && maintenance?.enabled) {
    return (
      <StoreSettingsProvider>
        <FaviconManager />
        <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-white px-4 py-12 text-center">
          <div className="w-full max-w-lg rounded-3xl border border-gray-200 bg-white p-8 sm:p-10 shadow-xl space-y-5">
            <MaintenanceLogo />
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
                Under Maintenance
              </h1>
              <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
                {maintenance.message ||
                  "We are currently performing scheduled maintenance. Please check back soon."}
              </p>
            </div>
            {maintenance.endsAt && (
              <div className="pt-2">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Back online in
                </p>
                <CountdownTimer
                  targetDate={maintenance.endsAt}
                  serverTime={maintenance.serverTime}
                  variant="card"
                  onExpire={checkMaintenance}
                />
              </div>
            )}
          </div>
        </div>
      </StoreSettingsProvider>
    );
  }

  return (
    <StoreSettingsProvider>
      <FaviconManager />
      <div className="min-h-screen flex flex-col">
        {/* Tracking pixels — only on storefront, not dashboard */}
        {!hideNav && <TrackingScripts />}

        {/* TopBanner sits BEFORE the sticky wrapper → scrolls away on page scroll */}
        {!hideNav && <TopBanner />}

        {!hideNav && (
          <div
            className={`sticky top-0 z-60 backdrop-blur-md backdrop-saturate-150 ${
              isHome
                ? "bg-white/25 border-b border-white/10"
                : "bg-white/70 border-b border-black/5"
            }`}
          >
            <Navbar />
            {/* <MegaMenuNavbar /> */}
          </div>
        )}

        <main className="flex-1">{children}</main>

        {!hideNav && <MessengerFloat />}

        {!hideNav && isHome && <TypographicHero />}

        {!hideNav && <Footer />}
      </div>
    </StoreSettingsProvider>
  );
}
