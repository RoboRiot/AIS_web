/* eslint-disable @next/next/no-img-element -- private evidence stays in the browser */
import { useEffect, useRef, useState } from "react";
import TrailerNumberSearch from "./TrailerNumberSearch";
import { displayNumber } from "./trailerNumberSearch.cjs";
import Guide from "./Guide";
import Evidence from "./Evidence";
import PadLevel, {
  LevelSummary,
  firstMissing,
  levelDone,
  groupCorners,
} from "./PadLevel";
import { send } from "./PrivatePage";
import s from "./check.module.css";

const emptyContact = (role) => ({ role, name: "", email: "", phone: "" });
const stepUnit = (f, fields) =>
  f.unit === "slope" ? (fields.gradeUnit === "Degrees" ? "°" : "%") : f.unit;
const contactFields = [
  { key: "name", label: "Name" },
  { key: "phone", label: "Phone", type: "tel" },
  { key: "email", label: "Email", type: "email" },
];
function Field({
  field: f,
  value = "",
  update,
  fields,
  missing,
  required = true,
}) {
  if (f.control === "radio") {
    return (
      <fieldset className={s.wide}>
        <legend className={s.question}>{f.label}</legend>
        <div className={s.choices}>
          {f.options.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name={f.key}
                value={option}
                checked={value === option}
                required={required && !f.optional}
                onChange={() => update(option)}
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  const unknown = f.unit && value === missing;
  const props = {
    value: unknown ? "" : value,
    onChange: (e) => update(e.target.value),
    required: required && !f.optional && !unknown,
    disabled: unknown,
    autoComplete: "off",
    "aria-label": f.label,
  };
  return (
    <div className={f.long ? s.wide : s.field}>
      <label>
        {f.label}
        {f.optional ? " (optional)" : ""}
        {f.options ? (
          <select {...props}>
            <option value="">Choose one</option>
            {f.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : f.long ? (
          <textarea {...props} rows={3} maxLength={600} />
        ) : (
          <span className={s.input}>
            <input
              {...props}
              type={f.unit ? "number" : f.type || "text"}
              inputMode={f.unit ? "decimal" : undefined}
              min={f.min}
              step={f.unit ? "0.001" : undefined}
              max={f.unit ? "99999.999" : undefined}
              maxLength={f.max || 200}
            />
            {f.unit && <span>{stepUnit(f, fields)}</span>}
          </span>
        )}
      </label>
      {f.unit && (
        <label className={s.smallCheck}>
          <input
            type="checkbox"
            checked={!!unknown}
            onChange={(e) => update(e.target.checked ? missing : "")}
          />
          Not verified
        </label>
      )}
    </div>
  );
}
function DataList({ fields, values, missing }) {
  return (
    <dl className={s.list}>
      {fields
        .filter((f) => values[f.key])
        .map((f) => (
          <div key={f.key}>
            <dt>{f.label}</dt>
            <dd>
              {values[f.key]}
              {f.unit && values[f.key] !== missing
                ? " " + stepUnit(f, values)
                : ""}
            </dd>
          </div>
        ))}
    </dl>
  );
}
function problem(step, data, schema) {
  const filled = (v) => typeof v === "string" && v.trim();
  if (step.key === "site") {
    if (!data.trailer) return "Select a trailer.";
    if (
      schema.siteFields.some((f) => !filled(data.site[f.key])) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.site.email)
    )
      return "Check the facility and your contact details.";
  } else if (step.key === "contacts") {
    if (
      data.contacts.some(
        (c) =>
          !filled(c.role) ||
          !filled(c.name) ||
          !/^[-+()\d .x#]+$/i.test(c.phone) ||
          c.phone.replace(/\D/g, "").length < 7 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email),
      )
    )
      return "Enter a name, phone and email for every contact.";
  } else if (step.fields) {
    if (step.key === "level") {
      const missing = schema.levelSteps.find((item) => !levelDone(data, item));
      if (missing) return "Photograph and verify " + missing.label + ".";
    }
    for (const f of step.fields) {
      const v = data.fields[f.key];
      if (f.control === "radio" && !f.options.includes(v))
        return "Select Yes or No for injector use.";
      if (!f.optional && !filled(v))
        return "Complete " + f.label.toLowerCase() + ".";
      if (
        f.unit &&
        v !== schema.missing &&
        (!/^\d{1,5}(?:\.\d{1,3})?$/.test(v) || Number(v) < f.min)
      )
        return "Check the reading for " + f.label.toLowerCase() + ".";
    }
    if (
      step.fields.some(
        (f) =>
          (f.options || f.unit) && schema.flagged.includes(data.fields[f.key]),
      ) &&
      !filled(data.fields[step.key + "Notes"])
    )
      return "Add a note about what needs follow-up.";
    for (const slot of step.photos || [])
      if (!data.photos.some((p) => p.key === slot.key))
        return "Add a photo for " + slot.label.toLowerCase() + ".";
  }
  return "";
}

export default function SiteCheck() {
  const [invite, setInvite] = useState(""),
    [code, setCode] = useState(""),
    [phase, setPhase] = useState("loading");
  const [schema, setSchema] = useState(null),
    [fleet, setFleet] = useState([]),
    [term, setTerm] = useState("");
  const [levelIndex, setLevelIndex] = useState(0);
  const [step, setStep] = useState(0),
    [data, setData] = useState(null),
    [revision, setRevision] = useState(0),
    [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false);
  const [confirmed, setConfirmed] = useState(false),
    [dirty, setDirty] = useState(false),
    [saved, setSaved] = useState(false);
  const title = useRef(null),
    lock = useRef(false);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!/^[a-f0-9]{32}$/.test(id)) {
      setPhase("invalid");
      return;
    }
    setInvite(id);
    setPhase("locked");
  }, []);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [step, phase, levelIndex]);
  async function run(task) {
    if (lock.current || uploading) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e.message || "Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const change = (patch) => {
    setData((old) => ({
      ...old,
      ...(typeof patch === "function" ? patch(old) : patch),
    }));
    setDirty(true);
    setConfirmed(false);
    setSaved(false);
    setError("");
  };
  const select = (t) => {
    change({ trailer: t });
    setTerm("");
  };
  const goLevel = (index) => {
    setError("");
    setMenu(false);
    setLevelIndex(index);
  };
  const move = (i) => {
    if (steps[i].key === "level")
      setLevelIndex(firstMissing(data, schema.levelSteps));
    setError("");
    setMenu(false);
    setStep(i);
  };
  const unlock = (e) => {
    e.preventDefault();
    run(async () => {
      const response = await send({ action: "unlock", id: invite, code });
      setCode("");
      if (["approved", "pending"].includes(response.report?.status)) {
        setPhase(response.report.status);
        return;
      }
      const { schema, fleet, report } = response;
      setFleet(fleet);
      setSchema(schema);
      setNotes(report?.notes || "");
      const savedTrailer = report?.trailer;
      const trailer =
        fleet.find(
          (t) =>
            t.id === savedTrailer?.id &&
            t.number === savedTrailer.number &&
            t.model === savedTrailer.model,
        ) || null;
      setData({
        trailer,
        site: report?.site || {},
        fields: report?.fields || {},
        levels: report?.levels || [],
        photos: report?.photos || [],
        contacts: report?.contacts || schema.contactRoles.map(emptyContact),
      });
      setSaved(!!report);
      setDirty(false);
      setRevision(report?.revision || 0);
      setConfirmed(false);
      setTerm("");
      setStep(0);
      setLevelIndex(0);
      setPhase("editing");
      if (savedTrailer && !trailer)
        setError("The trailer listing changed. Please confirm it again.");
    });
  };
  const persist = async (action) => {
    const { trailer, ...values } = data;
    const result = await send({
      id: invite,
      revision,
      action,
      data: {
        ...values,
        trailerId: trailer.id,
        trailerNumber: trailer.number,
        trailerModel: trailer.model,
        confirmed,
      },
    });
    setRevision(result.revision);
    setSaved(true);
    setDirty(false);
    if (action === "submit") {
      setPhase("pending");
      setData(null);
    }
  };
  const closed = phase === "pending" || phase === "approved";
  if (phase !== "editing")
    return (
      <main className={s.start}>
        <div className={s.eyebrow}>Advanced Imaging Services</div>
        <h1 ref={title} tabIndex={-1}>
          {phase === "pending"
            ? "Sent for review"
            : phase === "approved"
              ? "Site check approved"
              : "Preliminary site check"}
        </h1>
        <div className={s.guide}>
          <Guide kind={closed ? "review" : "start"} />
        </div>
        {phase === "loading" ? (
          <p>Opening site check…</p>
        ) : phase === "invalid" ? (
          <p>
            Open the full invitation link from your AIS coordinator. You’ll also
            need your separate access code.
          </p>
        ) : closed ? (
          <>
            <p>
              {phase === "pending"
                ? "Your report is with the AIS review team. If corrections are needed, use this same link and code to update it."
                : "The AIS team has reviewed and approved this preliminary report."}
            </p>
            <p>
              This check covers site planning only. Delivery and clinical use
              are confirmed separately.
            </p>
          </>
        ) : (
          <>
            <p>
              {phase === "saved"
                ? "Your draft is saved. Use this same invitation and code to continue."
                : "Before your trailer arrives, walk the proposed site with Facilities. Have the trailer number, measurements and contact details ready."}
            </p>
            <form onSubmit={unlock} className={s.stack}>
              <label>
                Access code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  pattern="[0-9]{8}"
                  placeholder="8 digits"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </label>
              {error && (
                <p className={s.alert} role="alert">
                  {error}
                </p>
              )}
              <button
                className={s.primary}
                disabled={busy || code.length !== 8}
              >
                {busy ? "Opening…" : "Open site check →"}
              </button>
            </form>
          </>
        )}
      </main>
    );
  const steps = [
    { key: "site", title: "Trailer and site" },
    ...schema.groups,
    { key: "contacts", title: "Site contacts" },
    { key: "review", title: "Review site check" },
  ];
  const current = steps[step],
    last = step === steps.length - 1;
  const inLevel = current.key === "level";
  const activeLevel = inLevel ? schema.levelSteps[levelIndex] : null;
  const corners = groupCorners(schema.levelSteps, data);
  const cornerIndex = activeLevel
    ? corners.findIndex((c) => c.corner === activeLevel.corner)
    : corners.length;
  const currentCorner = corners[cornerIndex];
  const previousCorner = corners[cornerIndex - 1];
  const pendingIndex = firstMissing(data, schema.levelSteps);
  const levelsComplete = pendingIndex === schema.levelSteps.length;
  const levelSummary = (
    <LevelSummary
      data={data}
      steps={schema.levelSteps}
      onEdit={(index) => {
        move(steps.findIndex((item) => item.key === "level"));
        goLevel(index);
      }}
    />
  );
  const issues = steps.map((item) => problem(item, data, schema)),
    firstIssue = issues.findIndex(Boolean);
  const updateField = (key, v) =>
    change({ fields: { ...data.fields, [key]: v } });
  const changeContact = (i, key, v) =>
    change({
      contacts: data.contacts.map((c, k) => (i === k ? { ...c, [key]: v } : c)),
    });
  const hasFlag = (g) =>
    g.fields?.some(
      (f) =>
        (f.options || f.unit) && schema.flagged.includes(data.fields[f.key]),
    );
  const rail = (
    <div className={s.rail}>
      <div className={s.eyebrow}>Pre-arrival</div>
      <h2>Site checklist</h2>
      {steps.map((item, i) => (
        <button
          type="button"
          key={item.key}
          disabled={busy || uploading || (!data.trailer && i > 0)}
          aria-current={i === step ? "step" : undefined}
          onClick={() => move(i)}
        >
          <span>
            {!issues[i] && !["review"].includes(item.key) ? "✓" : i + 1}
          </span>
          {item.title}
        </button>
      ))}
    </div>
  );
  const proceed = (e) => {
    e.preventDefault();
    if (activeLevel) {
      if (!currentCorner.complete) {
        setError(
          "Add both level photos and verify both readings at this corner.",
        );
        return;
      }
      // Back and Next move between physical corners. Editing an already
      // completed check returns directly to its summary.
      const nextCorner = corners[cornerIndex + 1];
      goLevel(levelsComplete || !nextCorner ? pendingIndex : nextCorner.start);
      return;
    }
    if (issues[step]) {
      setError(issues[step]);
      return;
    }
    if (!last) {
      move(step + 1);
      return;
    }
    if (firstIssue >= 0) {
      move(firstIssue);
      setError(issues[firstIssue]);
      return;
    }
    if (!confirmed) {
      setError("Confirm the report before sending.");
      return;
    }
    run(() => persist("submit"));
  };
  return (
    <main className={s.shell}>
      <div className={s.bar}>
        <button
          className={s.text}
          disabled={busy || uploading || !data.trailer}
          onClick={() =>
            run(async () => {
              await persist("draft");
              await send({ action: "close", id: invite });
              setPhase("saved");
              setData(null);
            })
          }
        >
          Save &amp; close
        </button>
        <strong>
          {data.trailer ? displayNumber(data.trailer.number) : "Pre-arrival"}
        </strong>
        <span>
          {busy
            ? "Working…"
            : dirty
              ? "Unsaved changes"
              : saved
                ? "Draft saved"
                : "Private site check"}
        </span>
      </div>
      {notes && (
        <div className={s.alert}>
          <strong>Corrections requested</strong>
          <p>{notes}</p>
        </div>
      )}
      <div className={s.layout}>
        <aside className={s.desktop}>{rail}</aside>
        <form className={s.paper} onSubmit={proceed}>
          <div className={s.between}>
            <span className={s.eyebrow}>
              Step {step + 1} of {steps.length} · Pre-arrival
            </span>
            <button
              type="button"
              className={s.menu}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              Checklist
            </button>
          </div>
          <progress
            max={steps.length}
            value={step + 1}
            aria-label="Checklist progress"
          />
          {menu && <div className={s.mobile}>{rail}</div>}
          <h1 tabIndex={-1} ref={title}>
            {current.key === "site" && !data.trailer
              ? "Which trailer is coming?"
              : current.title}
          </h1>
          <fieldset disabled={busy} className={s.stack}>
            {current.key === "site" ? (
              <>
                {!data.trailer ? (
                  <>
                    <p>
                      Match the AIS number on your booking. Contact your
                      coordinator if it isn’t listed.
                    </p>
                    <TrailerNumberSearch
                      fleet={fleet}
                      value={term}
                      onChange={setTerm}
                      onSelect={select}
                    />
                  </>
                ) : (
                  <>
                    <div className={s.selection}>
                      <div>
                        <strong>{displayNumber(data.trailer.number)}</strong>
                        <p>{data.trailer.model || "Model not listed"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => select(null)}
                        className={s.text}
                      >
                        Change trailer
                      </button>
                    </div>
                    <div className={s.guide}>
                      <Guide kind="start" />
                    </div>
                    {schema.siteFields.map((f) => (
                      <Field
                        key={f.key}
                        field={f}
                        value={data.site[f.key]}
                        update={(v) =>
                          change({ site: { ...data.site, [f.key]: v } })
                        }
                      />
                    ))}
                  </>
                )}
              </>
            ) : activeLevel ? (
              <PadLevel
                key={activeLevel.corner}
                active={activeLevel}
                corner={currentCorner}
                corners={corners}
                onGo={goLevel}
                data={data}
                change={change}
                busy={busy || uploading}
                onBusy={setUploading}
              />
            ) : current.key === "contacts" ? (
              <>
                <p>
                  List the people AIS should contact about delivery, scanner
                  access, utilities and the network. One person may cover more
                  than one role.
                </p>
                {data.contacts.map((c, i) => (
                  <section key={i} className={s.block}>
                    {i < schema.contactRoles.length ? (
                      <h2>{c.role}</h2>
                    ) : (
                      <div className={s.between}>
                        <h2>Other contact</h2>
                        <button
                          type="button"
                          className={s.text}
                          onClick={() =>
                            change({
                              contacts: data.contacts.filter((_, k) => i !== k),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    {(i < schema.contactRoles.length
                      ? contactFields
                      : [{ key: "role", label: "Role" }, ...contactFields]
                    ).map((f) => (
                      <Field
                        key={f.key}
                        field={{
                          ...f,
                          max: { role: 80, name: 100, phone: 40, email: 180 }[
                            f.key
                          ],
                        }}
                        value={c[f.key]}
                        update={(v) => changeContact(i, f.key, v)}
                      />
                    ))}
                  </section>
                ))}
                {data.contacts.length < 20 && (
                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() =>
                      change({ contacts: [...data.contacts, emptyContact("")] })
                    }
                  >
                    + Add another contact
                  </button>
                )}
              </>
            ) : last ? (
              <>
                <div className={s.guide}>
                  <Guide kind="review" />
                </div>
                <p>
                  Check the trailer, site details and photos. AIS will review
                  your report before the team receives a summary.
                </p>
                {steps.slice(0, -1).map((item, i) => (
                  <section className={s.block} key={item.key}>
                    <div className={s.between}>
                      <h2>{item.title}</h2>
                      <button
                        type="button"
                        className={s.text}
                        onClick={() => move(i)}
                      >
                        Edit<span className={s.sr}> {item.title}</span>
                      </button>
                    </div>
                    {issues[i] && <p className={s.alert}>{issues[i]}</p>}
                    {hasFlag(item) && (
                      <strong className={s.alert}>Follow-up needed</strong>
                    )}
                    {item.key === "site" ? (
                      <>
                        <strong>
                          {displayNumber(data.trailer.number)} ·{" "}
                          {data.trailer.model}
                        </strong>
                        <DataList
                          fields={schema.siteFields}
                          values={data.site}
                        />
                      </>
                    ) : item.key === "contacts" ? (
                      data.contacts.map((c, k) => (
                        <div key={k}>
                          <strong>{c.role}</strong>
                          <p>
                            {c.name} · {c.phone}
                            <br />
                            {c.email}
                          </p>
                        </div>
                      ))
                    ) : (
                      <>
                        <DataList
                          fields={item.fields}
                          values={data.fields}
                          missing={schema.missing}
                        />
                        {item.key === "level" && levelSummary}
                        {item.photos?.map((slot) => {
                          const p = data.photos.find((p) => p.key === slot.key);
                          return p ? (
                            <details key={slot.key}>
                              <summary>{p.label}</summary>
                              <img src={p.dataUrl} alt={p.label} />
                            </details>
                          ) : null;
                        })}
                      </>
                    )}
                  </section>
                ))}
                <label className={s.check}>
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    required
                  />
                  I checked these details and have permission to share the
                  contacts and photos with AIS. The photos contain no people,
                  patient information or access codes.
                </label>
              </>
            ) : (
              <>
                {inLevel ? (
                  <>
                    <h2>All four corners recorded</h2>
                    <p>
                      Select a reading to review its photo or make a correction.
                      Describe the pad and note any concerns below.
                    </p>
                    {levelSummary}
                  </>
                ) : (
                  <>
                    <div className={s.guide}>
                      <Guide kind={current.key} />
                    </div>
                    <p>{current.description}</p>
                  </>
                )}
                <div className={s.grid}>
                  {current.fields
                    .filter((f) => !f.optional)
                    .map((f) => (
                      <Field
                        key={f.key}
                        field={f}
                        value={data.fields[f.key]}
                        fields={data.fields}
                        missing={schema.missing}
                        update={(v) => updateField(f.key, v)}
                      />
                    ))}
                </div>
                {current.photos && (
                  <>
                    <h2>Site photos</h2>
                    <p>
                      Keep people, patient information and access codes out of
                      view.
                    </p>
                    {current.photos.map((slot) => (
                      <Evidence
                        key={slot.key}
                        slot={slot}
                        photo={data.photos.find((p) => p.key === slot.key)}
                        disabled={uploading || busy}
                        onBusy={setUploading}
                        onChange={(p) =>
                          change({
                            photos: [
                              ...data.photos.filter(
                                (other) => other.key !== p.key,
                              ),
                              p,
                            ],
                          })
                        }
                      />
                    ))}
                  </>
                )}
                {hasFlag(current) && (
                  <p className={s.alert}>
                    Record what needs verification and who will follow up.
                  </p>
                )}
                {current.fields
                  .filter((f) => f.optional)
                  .map((f) => (
                    <Field
                      key={f.key}
                      field={{ ...f, optional: !hasFlag(current) }}
                      value={data.fields[f.key]}
                      update={(v) => updateField(f.key, v)}
                    />
                  ))}
              </>
            )}
          </fieldset>
          {error && (
            <p className={s.alert} role="alert">
              {error}
            </p>
          )}
          {data.trailer && (
            <>
              <div className={s.actions}>
                {step > 0 && (
                  <button
                    type="button"
                    className={s.secondary}
                    disabled={busy || uploading}
                    onClick={() =>
                      inLevel && previousCorner
                        ? goLevel(previousCorner.start)
                        : move(step - 1)
                    }
                  >
                    Back
                  </button>
                )}
                <button
                  className={s.primary}
                  type="submit"
                  disabled={
                    busy ||
                    uploading ||
                    (last && !confirmed) ||
                    (activeLevel && !currentCorner.complete)
                  }
                >
                  {busy
                    ? "Please wait…"
                    : activeLevel
                      ? levelsComplete
                        ? "Review readings →"
                        : "Next corner →"
                      : last
                        ? "Send for AIS review"
                        : "Continue →"}
                </button>
              </div>
              <p className={s.hint}>
                Use Save &amp; close to resume with the same link and code.
              </p>
            </>
          )}
        </form>
      </div>
    </main>
  );
}
