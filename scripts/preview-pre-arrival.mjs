// Run only on loopback. No Firebase Admin, live Slack client, or production routes are loaded.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import next from "next";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!process.argv[2])
  throw Error("Pass the local Magmo checkout as the first argument.");
const magmo = resolve(process.argv[2]);
const magmoRequire = createRequire(join(magmo, "package.json"));
const { fixture } = magmoRequire("./test/support/preArrivalFixtures.cjs");
const { verifyBridge, safeError } = magmoRequire("./lib/preArrivalService.cjs");
const { contactRoles, photos, levelSteps } = magmoRequire(
  "./lib/preArrivalContract.cjs",
);
const sharp = magmoRequire("sharp");
const hostname = "127.0.0.1",
  port = Number(process.argv[3] || 3238),
  host = hostname + ":" + port,
  webOrigin = "http://" + host;
const secret = randomBytes(32).toString("hex");
Object.assign(process.env, {
  NODE_ENV: "development",
  NEXT_TELEMETRY_DISABLED: "1",
  PRE_ARRIVAL_LOCAL: "1",
  PRE_ARRIVAL_MAGMO_ORIGIN: webOrigin,
  PRE_ARRIVAL_BRIDGE_SECRET: secret,
});
const tmp = join(root, ".tmp");
mkdirSync(tmp, { recursive: true });
const dir = mkdtempSync(join(tmp, "pre-arrival-ui-"));
for (const path of [
  "components/preArrival",
  "pages/pre-arrival",
  "pages/api/pre-arrival.js",
])
  cpSync(join(root, path), join(dir, path), { recursive: true });
for (const path of [
  "lib/preArrivalContract.cjs",
  "components/PreArrivalReview.js",
  "components/PreArrivalReview.module.css",
])
  cpSync(join(magmo, path), join(dir, path));
writeFileSync(
  join(dir, "pages/pre-arrival-review.js"),
  'import Review from "../components/PreArrivalReview"; export default function Page(){return <Review preview/>;}',
);
writeFileSync(
  join(dir, "next.config.mjs"),
  "export default {devIndicators:false,reactStrictMode:true};",
);
const app = next({ dev: true, dir, hostname, port });
const { api, user } = fixture({ secret, webOrigin, clock: Date.now });
const blank = await api.review(user, { action: "invite" });
const seed = async (action) => {
  const invite = await api.review(user, { action: "invite" });
  const id = invite.url.split("#")[1];
  const { session, fleet } = await api.customer({
    action: "unlock",
    id,
    code: invite.code,
  });
  const trailer = fleet.find((t) => t.number === 9);
  const site = {
    name:
      action === "draft"
        ? "North Valley Imaging · Demo"
        : "Lakeside Imaging · Demo",
    address: "100 Sample Way, Example, CA 00000",
    date: new Date().toISOString().slice(0, 10),
    preparedBy: "Casey Example",
    email: "casey@example.invalid",
  };
  const fields = {
    pad: "Concrete pad by the east wing, marked E2",
    condition: "Firm and level",
    length: "68",
    width: "34",
    front: "10",
    rear: "10",
    driver: "12",
    passenger: "13",
    height: "17",
    approach: "Approach and turn clear",
    cable: "28",
    outlet: "Enclosed exterior pedestal at the east wall, sample connector",
    installed: "Installed and accessible",
    volts: "480",
    amps: "200",
    serviceAmps: "200",
    phase: "Three-phase",
    entrance: "East lobby via sidewalk and curb cut",
    walk: "48",
    accessible: "Step-free and clear",
    spigot: "Available",
    faucet: "East wall by the loading bay",
    hose: "40",
    injectorUse: action === "submit" ? "Yes" : "",
  };
  const evidence = await Promise.all(
    photos.map(async ({ key, label }, i) => {
      // Demonstration cards, never represented as field photos.
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="510"><rect width="900" height="510" fill="#e1f1ee"/><rect x="60" y="64" width="110" height="8" fill="#e88945"/><g font-family="Segoe UI, sans-serif" fill="#18455b"><text x="60" y="150" font-size="26">PREVIEW  /  SAMPLE PHOTO 0' +
        (i + 1) +
        '</text><text x="60" y="250" font-size="40" font-weight="bold">' +
        label +
        '</text><text x="60" y="420" font-size="22">Synthetic walkthrough  ·  No site data</text></g></svg>';
      return {
        key,
        dataUrl:
          "data:image/jpeg;base64," +
          (await sharp(Buffer.from(svg)).jpeg().toBuffer()).toString("base64"),
      };
    }),
  );
  const readings = [
    "0.02",
    "-0.01",
    "0",
    "0.02",
    "-0.01",
    "0",
    "0.01",
    "-0.02",
  ];
  const levels = levelSteps.map((step, index) => ({
    key: step.key,
    unit: "°",
    measurement: readings[index],
    source: "manual",
    confirmation: action === "submit" ? "engineer" : "",
  }));
  for (const [index, step] of levelSteps.entries()) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#1d384a"/><rect x="28" y="81" width="584" height="158" rx="16" fill="#ffbc5c"/><rect x="160" y="95" width="320" height="130" rx="10" fill="#294652"/><rect x="172" y="106" width="296" height="108" rx="5" fill="#e1efce"/><g text-anchor="middle" font-family="Segoe UI, sans-serif"><text x="320" y="48" fill="white" font-size="22">DEMO  /  ' +
      step.label +
      '</text><text x="320" y="186" font-size="76" fill="#153032">' +
      readings[index] +
      '°</text><text x="320" y="288" fill="white" font-size="18">Simulated level reading</text></g></svg>';
    evidence.push({
      key: step.key,
      label: step.label,
      dataUrl:
        "data:image/jpeg;base64," +
        (await sharp(Buffer.from(svg)).jpeg().toBuffer()).toString("base64"),
    });
  }
  const contacts = contactRoles.map((role, i) => ({
    role,
    name: ["Morgan", "Jordan", "Drew", "Taylor"][i] + " Example",
    phone: "(202) 555-010" + i,
    email: "demo" + i + "@example.invalid",
  }));
  await api.customer({
    id,
    session,
    action,
    revision: 0,
    data: {
      site,
      fields,
      contacts,
      levels,
      photos: evidence,
      trailerId: trailer.id,
      trailerNumber: trailer.number,
      trailerModel: trailer.model,
      confirmed: action === "submit",
    },
  });
  return { url: invite.url, code: invite.code, id };
};
const draft = await seed("draft"),
  pending = await seed("submit");
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer(async (req, res) => {
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== webOrigin)
  ) {
    res.writeHead(403).end();
    return;
  }
  const url = new URL(req.url, webOrigin);
  if (
    ![
      "/api/trailers/pre-arrival-review",
      "/api/trailers/pre-arrival-intake",
    ].includes(url.pathname)
  )
    return handle(req, res);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024000) throw Error("Oversize");
    }
    const body = raw
      ? JSON.parse(raw)
      : url.searchParams.get("id")
        ? { action: "get", id: url.searchParams.get("id") }
        : { action: "list" };
    if (url.pathname.endsWith("-intake")) {
      verifyBridge(secret, body, req.headers);
      res.end(JSON.stringify(await api.customer(body)));
    } else res.end(JSON.stringify(await api.review(user, body)));
  } catch (error) {
    const result = safeError(error);
    if (!error.preArrivalStatus) console.error(error.message);
    res.statusCode = result.status;
    res.end(JSON.stringify({ error: result.error }));
  }
});
server.listen(port, hostname, () => {
  const ready = {
    pid: process.pid,
    dir,
    webOrigin,
    blank,
    draft,
    review: webOrigin + "/pre-arrival-review?id=" + pending.id,
  };
  writeFileSync(
    join(tmp, "pre-arrival-preview-" + port + ".json"),
    JSON.stringify(ready),
  );
  console.log(JSON.stringify(ready));
});
