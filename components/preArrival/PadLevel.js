import { useId, useRef, useState } from "react";
import Evidence from "./Evidence";
import SiteLevelReading, { valid } from "./SiteLevelReading";
import { analyzeLevelPhoto, initialLevelReading } from "./siteLevelPhoto.cjs";
import s from "./PadLevel.module.css";

const names = {
  "front-left": "Front left",
  "front-right": "Front right",
  "back-right": "Back right",
  "back-left": "Back left",
};
const centers = {
  "front-left": [97, 55],
  "front-right": [263, 55],
  "back-right": [263, 189],
  "back-left": [97, 189],
};
const direction = (step) =>
  step.axis === "across" ? "Left to right" : "Front to back";
const entry = (data, step) => data.levels.find((r) => r.key === step.key);
export function levelDone(data, step) {
  const r = entry(data, step);
  return Boolean(
    r?.confirmation &&
    valid(String(r.measurement ?? "")) &&
    r.unit &&
    data.photos.some((p) => p.key === step.key && p.dataUrl),
  );
}
export function firstMissing(data, steps) {
  const index = steps.findIndex((step) => !levelDone(data, step));
  return index < 0 ? steps.length : index;
}

export function groupCorners(steps, data) {
  return [...new Set(steps.map((s) => s.corner))].map((corner) => {
    const pair = steps.filter((s) => s.corner === corner);
    const pending = pair.find((step) => !levelDone(data, step));
    return {
      corner,
      pair,
      complete: !pending,
      start: steps.indexOf(pending || pair[0]),
    };
  });
}

// Keep the same top-down orientation on every screen. The guide moves the
// instrument, never the pad, so the two readings at a point stay together.
function PadMap({ active, corners }) {
  const across = active.axis === "across";
  return (
    <svg
      className={s.map}
      viewBox="0 0 360 244"
      role="img"
      aria-label={
        active.label +
        ". Top view of the landing pad, facing the trailer front."
      }
      data-corner={active.corner}
      data-axis={active.axis}
    >
      <rect width="360" height="244" fill="#f3f7f5" />
      <path
        d="M97 55H263V189H97Z"
        fill="#d6e4e4"
        stroke="#6e909b"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M180 55V189M97 122H263"
        stroke="#adc3c8"
        strokeWidth="1.2"
        strokeDasharray="4 5"
      />
      <g
        fill="#365667"
        fontSize="13"
        textAnchor="middle"
        fontWeight="700"
        letterSpacing="1.1"
      >
        <text x="180" y="21">
          FRONT
        </text>
        <text x="180" y="234">
          BACK
        </text>
        <text x="48" y="127">
          LEFT
        </text>
        <text x="312" y="127">
          RIGHT
        </text>
      </g>
      <path
        d="M180 48V32m-6 6 6-6 6 6"
        fill="none"
        stroke="#0b7169"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g stroke="#274656" strokeWidth="1.8" strokeLinejoin="round">
        <rect
          x="159"
          y="69"
          width="48"
          height="114"
          rx="5"
          fill="#bbced2"
          stroke="none"
        />
        {[151, 201].map((x) => (
          <g key={x}>
            {[139, 152, 165].map((y) => (
              <rect
                key={y}
                x={x}
                y={y}
                width="8"
                height="10"
                rx="2"
                fill="#496574"
              />
            ))}
          </g>
        ))}
        <rect x="157" y="65" width="46" height="114" rx="5" fill="#fffef9" />
        <path d="M161 76h38m-38 89h38" stroke="#adc5c9" />
        <rect x="161" y="84" width="38" height="23" rx="3" fill="#e1eaeb" />
        {[171, 189].map((x) => (
          <g key={x}>
            <circle cx={x} cy="95" r="6" fill="#f8fdfc" />
            <path
              d={"M" + (x - 3) + " 92l6 6m0-6-6 6"}
              stroke="#668696"
              strokeWidth="1.1"
            />
          </g>
        ))}
        <path d="M163 112h34v8h-34z" fill="#ffd18e" />
        <path d="M164 129h32m-32 5h32m-32 5h32m-32 5h32" stroke="#a5c3c6" />
        <path d="M158 69v101m44-101v101" stroke="#14837a" strokeWidth="2.5" />
        <path d="M164 178h8m16 0h8" stroke="#ee8739" strokeWidth="3" />
      </g>
      {corners.map(({ pair: [step], complete }) => {
        const [x, y] = centers[step.corner],
          current = active.corner === step.corner;
        return (
          <g key={step.corner} transform={"translate(" + x + " " + y + ")"}>
            {current && (
              <g
                transform={across ? "rotate(0)" : "rotate(90)"}
                data-indicator={active.axis}
              >
                <circle
                  r="24"
                  fill="#fff2d5"
                  stroke="#b95418"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                />
                <path
                  d="M-46 0H46 M-40 -6l-6 6 6 6 M40 -6l6 6 -6 6"
                  stroke="#b64e15"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <rect
                  x="-33"
                  y="-7"
                  width="66"
                  height="14"
                  rx="3.5"
                  fill="#ffae4e"
                  stroke="#743411"
                  strokeWidth="1.6"
                />
                <path
                  d="M-28 -6V6M28 -6V6"
                  stroke="#743411"
                  strokeWidth="2.2"
                />
              </g>
            )}
            <circle
              r={current ? 16 : 13}
              fill={current ? "#a83e0d" : complete ? "#08746a" : "#fff"}
              stroke={current || complete ? "#fff" : "#6f909c"}
              strokeWidth={current ? 2.5 : 1.8}
            />
            <text
              textAnchor="middle"
              fill={current || complete ? "white" : "#345266"}
              y="5.5"
              fontSize={current ? 17 : 15}
              fontWeight="750"
            >
              {step.point}
            </text>
            {complete && !current && (
              <path
                d="M8 10l3 3 6-7"
                stroke="#08655c"
                strokeWidth="3.4"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function LevelSummary({ data, steps, onEdit }) {
  return (
    <div className={s.summary}>
      <div className={s.titles}>
        <span>Pad corner</span>
        <span>Left / right</span>
        <span>Front / back</span>
      </div>
      {steps
        .filter((step) => step.axis === "across")
        .map((point) => (
          <div key={point.corner} className={s.row}>
            <strong>
              {point.point}. {names[point.corner]}
            </strong>
            {steps
              .filter((step) => step.corner === point.corner)
              .map((step) => {
                const r = entry(data, step);
                return (
                  <button
                    key={step.key}
                    type="button"
                    aria-label={"Edit " + step.label}
                    onClick={() => onEdit(steps.indexOf(step))}
                  >
                    {levelDone(data, step)
                      ? r.measurement + " " + r.unit
                      : "Add"}
                  </button>
                );
              })}
          </div>
        ))}
    </div>
  );
}

function AxisEditor({ step, data, change, busy, onBusy, highlight, editorId }) {
  const [analysis, setAnalysis] = useState(null);
  const tool = useRef(null);
  const reading = entry(data, step);
  const photo = data.photos.find((p) => p.key === step.key);
  const replace = (old, r) => [
    ...old.levels.filter((level) => level.key !== step.key),
    { ...r, key: step.key },
  ];
  const capture = async (p) => {
    const result = await analyzeLevelPhoto(p.dataUrl);
    setAnalysis(result);
    change((old) => ({
      photos: [...old.photos.filter((item) => item.key !== step.key), p],
      levels: replace(old, initialLevelReading(result)),
    }));
    requestAnimationFrame(() =>
      tool.current?.scrollIntoView({ block: "nearest" }),
    );
  };
  // When reopening a draft, use the saved observation. Rechecking a
  // recompressed copy would risk changing an already verified reading.
  const savedAnalysis =
    reading?.source === "photo" ? { status: "centered" } : null;
  return (
    <section
      id={editorId}
      data-axis={step.axis}
      className={s.editor}
      aria-label={step.label}
      tabIndex={-1}
      onPointerDownCapture={highlight}
      onFocusCapture={highlight}
    >
      <h3>
        <span aria-hidden="true">{step.axis === "across" ? "↔" : "↕"}</span>
        {direction(step)}
      </h3>
      <Evidence
        level
        slot={step}
        photo={photo}
        disabled={busy}
        onBusy={onBusy}
        onChange={capture}
      />
      {photo && (
        <div ref={tool} className={s.tool}>
          <SiteLevelReading
            photo={{ data: photo.dataUrl, analysis: analysis || savedAnalysis }}
            reading={reading}
            onChange={(changes) =>
              change((old) => ({
                levels: replace(old, {
                  ...entry(old, step),
                  confirmation: "",
                  ...changes,
                }),
              }))
            }
          />
        </div>
      )}
    </section>
  );
}

export default function PadLevel({
  active,
  corner,
  corners,
  data,
  change,
  busy,
  onBusy,
  onGo,
}) {
  const [axis, setAxis] = useState(active.axis);
  const selected = corner.pair.find((item) => item.axis === axis);
  const prefix = useId();
  const firstIncomplete = corners.find((c) => !c.complete);
  const jumpTo = (step) => {
    setAxis(step.axis);
    const editor = document.getElementById(prefix + step.key);
    editor?.focus({ preventScroll: true });
    editor?.scrollIntoView({ block: "start" });
  };
  return (
    <div className={s.walk}>
      <div className={s.info}>
        <strong>{names[corner.corner]}</strong>
        <span>
          Corner {active.point} of {corners.length}
        </span>
      </div>
      <div className={s.track} role="group" aria-label="Pad corners">
        {corners.map((c) => (
          <button
            key={c.corner}
            type="button"
            disabled={
              busy || (!c.complete && c !== corner && c !== firstIncomplete)
            }
            aria-label={names[c.corner] + (c.complete ? ", complete" : "")}
            aria-current={c === corner ? "step" : undefined}
            onClick={() => {
              if (c !== corner) onGo(c.start);
            }}
          >
            <span data-complete={c.complete} />
          </button>
        ))}
      </div>
      <div className={s.diagram}>
        <PadMap active={selected} corners={corners} />
      </div>
      <p>
        Take both readings at the orange point. Face the trailer front and
        measure left to right, then turn the level 90° to measure front to back.
      </p>
      <div className={s.tableWrap}>
        <table
          className={s.pairTable}
          aria-label={names[corner.corner] + " level readings"}
        >
          <thead>
            <tr>
              <th scope="col">
                <span aria-hidden="true">↔ </span>Left / right
              </th>
              <th scope="col">
                <span aria-hidden="true">↕ </span>Front / back
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className={s.values}>
              {corner.pair.map((step) => {
                const reading = entry(data, step);
                const done = levelDone(data, step);
                const value = reading?.measurement;
                const status = done
                  ? "✓ Verified"
                  : value
                    ? "Verify reading"
                    : data.photos.some((p) => p.key === step.key)
                      ? "Enter reading"
                      : "Add photo";
                return (
                  <td key={step.key} data-highlight={selected === step}>
                    <button
                      type="button"
                      aria-controls={prefix + step.key}
                      onClick={() => jumpTo(step)}
                      onFocus={() => setAxis(step.axis)}
                      data-done={done}
                    >
                      <strong>
                        {value ? value + " " + reading.unit : "—"}
                      </strong>
                      <span>{status}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
            <tr>
              <td colSpan={2} className={s.instruction}>
                Photograph the bubble and both marks or the digital display for
                each direction.
              </td>
            </tr>
            <tr>
              <td colSpan={2}>
                <div className={s.editors}>
                  {corner.pair.map((step) => (
                    <AxisEditor
                      key={step.key}
                      step={step}
                      data={data}
                      change={change}
                      busy={busy}
                      onBusy={onBusy}
                      editorId={prefix + step.key}
                      highlight={() => setAxis(step.axis)}
                    />
                  ))}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
