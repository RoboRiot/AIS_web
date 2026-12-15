import Head from "next/head";
import { useEffect } from "react";
import s from "./check.module.css";
export function PrivatePage({ children, preview }) {
  useEffect(() => {
    // A second link can have the same path. Never leave the old report on screen.
    const reload = () => window.location.reload();
    const restore = (event) => {
      if (event.persisted) reload();
    };
    window.addEventListener("hashchange", reload);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("hashchange", reload);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <div className={s.page}>
      <Head>
        <title>Preliminary site check | Advanced Imaging Services</title>
        <meta name="robots" content="noindex,nofollow,noarchive,nosnippet" />
        <meta name="referrer" content="no-referrer" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      {preview && (
        <div className={s.demo}>
          LOCAL PREVIEW · Sample trailers and contacts only · No live messages
        </div>
      )}
      {children}
    </div>
  );
}
export function privateProps({ res }) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  return {
    props: {
      preview:
        process.env.NODE_ENV === "development" &&
        process.env.PRE_ARRIVAL_LOCAL === "1",
    },
  };
}
export async function send(body) {
  const response = await fetch("/api/pre-arrival", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-AIS-Check": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.ok && body.action === "pdf") return response.blob();
  const value = await response.json().catch(() => ({
    error:
      "The response could not be confirmed. Reopen your link to check the saved status.",
  }));
  if (!response.ok || value.error)
    throw Object.assign(
      new Error(value.error || "The site check is unavailable."),
      { status: response.status },
    );
  return value;
}
