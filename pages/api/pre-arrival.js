import { createHmac } from "node:crypto";
import { renderReport } from "../../components/preArrival/renderReport.mjs";
export const config = { api: { bodyParser: { sizeLimit: "900kb" } } };
const fail = (res, status, error) => res.status(status).json({ error });
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (req.method !== "POST")
    return fail(res, 405, "Use your private invitation.");
  const body = req.body;
  if (
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "") ||
    req.headers["x-ais-check"] !== "1" ||
    !["unlock", "load", "draft", "submit", "pdf", "close"].includes(
      body?.action,
    ) ||
    !/^[0-9a-f]{32}$/.test(body.id) ||
    typeof body.id !== "string"
  )
    return fail(res, 400, "Use your private invitation.");
  const secret = process.env.PRE_ARRIVAL_BRIDGE_SECRET;
  const preview =
    process.env.NODE_ENV === "development" &&
    process.env.PRE_ARRIVAL_LOCAL === "1";
  const origin = process.env.PRE_ARRIVAL_MAGMO_ORIGIN;
  if (
    !secret ||
    secret.length < 32 ||
    !origin ||
    (!/^https:\/\/[\w.-]+$/.test(origin) &&
      !(preview && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)))
  )
    return fail(
      res,
      503,
      "Site checks are not available. Contact your AIS coordinator.",
    );
  const cookie = "aisSite_" + body.id;
  const setCookie = (value, age) =>
    res.setHeader(
      "Set-Cookie",
      cookie +
        "=" +
        value +
        "; Path=/api/pre-arrival; HttpOnly; SameSite=Strict; Max-Age=" +
        age +
        (preview ? "" : "; Secure"),
    );
  if (body.action === "close") {
    setCookie("", 0);
    return res.json({ closed: true });
  }
  const operation = { action: body.action, id: body.id };
  if (body.action === "unlock") {
    if (typeof body.code !== "string" || !/^\d{8}$/.test(body.code))
      return fail(res, 400, "Enter the eight-digit access code.");
    operation.code = body.code;
  } else if (body.action === "pdf") {
    operation.token = body.token;
  } else {
    operation.session = req.cookies[cookie];
    if (!operation.session) return fail(res, 401, "Enter your code again.");
    if (["draft", "submit"].includes(body.action)) {
      operation.revision = body.revision;
      operation.data = body.data;
    }
  }
  try {
    const payload = JSON.stringify(operation),
      timestamp = String(Date.now());
    const signature = createHmac("sha256", secret)
      .update("ais-pre-arrival-v1\n" + timestamp + "\n" + payload)
      .digest("base64url");
    const response = await fetch(origin + "/api/trailers/pre-arrival-intake", {
      method: "POST",
      redirect: "error",
      body: payload,
      cache: "no-store",
      signal: AbortSignal.timeout(35000),
      headers: {
        "Content-Type": "application/json",
        "X-AIS-Time": timestamp,
        "X-AIS-Signature": signature,
      },
    });
    const value = await response.json();
    if (!response.ok)
      return fail(
        res,
        response.status,
        value.error || "Unable to open the site check.",
      );
    if (body.action === "pdf") {
      if (value.report?.status !== "approved" || value.report.id !== body.id)
        return fail(res, 404, "Report unavailable.");
      const pdf = await renderReport(value.report, value.groups);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        'inline; filename="AIS' +
          Number(value.report.trailer.number) +
          '-preliminary-site-check.pdf"',
      );
      return res.send(Buffer.from(pdf));
    }
    if (value.session) {
      setCookie(value.session, 28800);
      delete value.session;
    }
    return res.json(value);
  } catch {
    return fail(
      res,
      503,
      "We couldn’t confirm the request. Reopen the invitation to check its status before retrying.",
    );
  }
}
