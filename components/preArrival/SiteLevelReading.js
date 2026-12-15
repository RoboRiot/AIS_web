import { useId, useRef, useState } from "react";
import s from "./SiteLevelReading.module.css";

const units = ["°", "%", "mm/m", "in/ft", "mm", "in"];
const span = { "%": 100, "mm/m": 1000, "in/ft": 12 };
const zoom = 8;
const maxAngle = 18;
const step = 0.01;
const radians = Math.PI / 180;
const asText = (value) => String(Number(value.toFixed(6)));
export const valid = (value) =>
  value.length <= 40 &&
  /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) &&
  Number.isFinite(Number(value));
function previewAngle(value, unit) {
  const degrees =
    unit === "°"
      ? Number(value)
      : Math.atan(Number(value) / span[unit]) / radians;
  return degrees * zoom;
}

// The graphic magnifies small slopes for editing. Never infer instrument
// calibration from a screen angle. Distances alone cannot express a slope.
function tiltAt(event, side, unit) {
  const { left, top, width, height } =
    event.currentTarget.getBoundingClientRect();
  const dx = Math.max(width * 0.25, side * (event.clientX - left - width / 2));
  const dy = side * (top + height / 2 - event.clientY);
  const degrees =
    Math.max(-maxAngle, Math.min(maxAngle, Math.atan2(dy, dx) / radians)) /
    zoom;
  const value =
    unit === "°" ? degrees : Math.tan(degrees * radians) * span[unit];
  return asText(Math.round(value / step) * step);
}

function Vial({ angle, active }) {
  return (
    <svg viewBox="0 0 336 152" aria-hidden="true" focusable="false">
      <path
        d="M0 76H336 M168 0V152"
        stroke="#8bb9c7"
        opacity=".65"
        strokeDasharray="5 5"
      />
      <g stroke="#94bbca" fill="none" strokeLinecap="round">
        {[1, -1].map((side) => (
          <g
            key={side}
            transform={side === 1 ? "" : "translate(336 0) scale(-1 1)"}
          >
            <path d="M11 25 Q-4 76 11 127" opacity=".5" />
            {Array.from({ length: 13 }, (_, i) => (
              <path
                key={i}
                d={i === 6 ? "M1 76H15" : i % 3 === 0 ? "M4 76H14" : "M5 76H9"}
                transform={"rotate(" + (i - 6) * 3 + " 168 76)"}
                strokeWidth={i === 6 ? 3 : 1.5}
              />
            ))}
          </g>
        ))}
      </g>
      <path d="M161 22H175L168 30Z M161 130H175L168 122Z" fill="#ffd27b" />
      <g className={s.beam} style={{ transform: "rotate(" + -angle + "deg)" }}>
        <rect
          x="22"
          y="49"
          width="292"
          height="54"
          rx="12"
          fill="#47657a"
          stroke="#0b1f2c"
          strokeWidth="3"
        />
        <rect x="26" y="49" width="284" height="49" rx="9" fill="#ffcc72" />
        <path d="M39 52H297" stroke="#ffedb3" strokeWidth="3" />
        <path d="M38 95H298" stroke="#dc9441" strokeWidth="3" />
        {[0, 1].map((i) => (
          <g key={i} transform={"translate(" + i * 247 + ",0)"}>
            <rect
              x="23"
              y="48"
              width="43"
              height="53"
              rx="9"
              fill="#386074"
              stroke="#86adba"
              strokeWidth="1.5"
            />
            <path
              d="M38 65L44 59L50 65 M38 84L44 90L50 84"
              stroke="white"
              fill="none"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M34 74H54"
              stroke="#95bdc9"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        ))}
        <rect x="78" y="53" width="180" height="41" rx="18" fill="#152e3e" />
        <rect
          x="83"
          y="58"
          width="170"
          height="31"
          rx="14"
          fill={active ? "#b3df58" : "#aac0c9"}
        />
        <path
          d="M97 62H240"
          stroke="white"
          strokeWidth="3"
          opacity=".74"
          strokeLinecap="round"
        />
        {active && (
          <g
            className={s.bubble}
            style={{ transform: "translateX(" + angle * 3.25 + "px)" }}
          >
            <ellipse
              cx="168"
              cy="72"
              rx="19.5"
              ry="11"
              fill="#f8ffe4"
              stroke="#456327"
              strokeWidth="2.2"
            />
            <path
              d="M153 73Q155 65 167 65"
              stroke="white"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
          </g>
        )}
        <path d="M144 58V89 M192 58V89" stroke="#162f36" strokeWidth="3" />
      </g>
    </svg>
  );
}

// Adapted from the local Magmo SiteLevelReading. A site visitor verifies
// the observation, even when the pad is not level.
export default function SiteLevelReading({ photo, reading, onChange }) {
  const details = useId(),
    entry = useRef(null),
    drag = useRef(null);
  const [preview, setPreview] = useState(null);
  if (!photo?.data) return null;
  const value = String(reading?.measurement ?? "");
  const unit = units.includes(reading?.unit) ? reading.unit : "°";
  const centered = photo.analysis?.status === "centered";
  const estimated = centered && reading?.source === "photo";
  const shown = preview ?? value;
  const canTilt = unit === "°" || !!span[unit];
  const zoomed = canTilt && valid(shown) ? previewAngle(shown, unit) : 0;
  const angle = Math.min(maxAngle, Math.max(-maxAngle, zoomed));
  const update = (measurement, u = unit) =>
    onChange({ measurement, unit: u, confirmation: "", source: "manual" });
  function adjust(amount) {
    const base = valid(value) ? Number(value) : 0;
    const next = asText(base + amount);
    if (valid(next)) update(next);
  }
  function key(e) {
    const direction = {
      "+": 1,
      "-": -1,
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
    }[e.key];
    if (!direction) return;
    e.preventDefault();
    e.stopPropagation();
    adjust((e.shiftKey ? 0.1 : step) * direction);
  }
  function begin(e) {
    if (e.button !== 0 || !e.isPrimary || e.currentTarget.matches(":disabled"))
      return;
    const box = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - box.left < box.width / 2 ? -1 : 1;
    drag.current = { id: e.pointerId, side };
    e.currentTarget.setPointerCapture(e.pointerId);
    setPreview(tiltAt(e, side, unit));
  }
  function end() {
    drag.current = null;
    setPreview(null);
  }
  function finish(e) {
    if (drag.current?.id !== e.pointerId) return;
    const result = tiltAt(e, drag.current.side, unit);
    end();
    update(result);
  }
  return (
    <div className={s.panel}>
      <div role="status" className={centered ? s.matched : s.review}>
        <strong>
          {centered ? "Bubble appears centered" : "Check your instrument"}
        </strong>
        <p>
          {centered
            ? "Photo estimate ≈ 0°. Check the instrument and adjust the reading if needed."
            : photo.analysis?.message ||
              "Check the instrument and enter the reading manually."}
        </p>
      </div>
      <div className={s.instrument}>
        <div className={s.header}>
          <span>
            {estimated && preview === null
              ? "Photo estimate"
              : "Manual reading"}
          </span>
          {canTilt && (
            <span>
              {Math.abs(zoomed) > maxAngle
                ? "Beyond tilt preview"
                : "Tilt view ×" + zoom}
            </span>
          )}
        </div>
        {canTilt && (
          <button
            type="button"
            className={s.dial}
            aria-label="Adjust tilt"
            aria-keyshortcuts="ArrowUp ArrowDown ArrowRight ArrowLeft"
            aria-describedby={details}
            data-dragging={preview !== null}
            onKeyDown={key}
            onClick={(e) => {
              if (e.detail === 0) entry.current?.focus();
            }}
            onPointerDown={begin}
            onPointerMove={(e) => {
              if (drag.current?.id === e.pointerId)
                setPreview(tiltAt(e, drag.current.side, unit));
            }}
            onPointerUp={finish}
            onPointerCancel={end}
            onLostPointerCapture={end}
          >
            <Vial angle={angle} active={valid(shown)} />
          </button>
        )}
        <div className={s.readout}>
          <button
            type="button"
            aria-label="Decrease reading"
            onClick={() => adjust(-step)}
          >
            −
          </button>
          <input
            ref={entry}
            type="text"
            aria-label="Measurement"
            aria-describedby={details}
            inputMode="decimal"
            autoComplete="off"
            maxLength={40}
            value={shown}
            placeholder="—"
            aria-invalid={!!value && !valid(value)}
            onKeyDown={(e) => {
              if (["ArrowUp", "ArrowDown"].includes(e.key)) key(e);
            }}
            onChange={(e) =>
              update(e.target.value.replace(",", ".").replace("−", "-"))
            }
          />
          <select
            aria-label="Unit"
            value={unit}
            onChange={(e) => update("", e.target.value)}
          >
            {units.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Increase reading"
            onClick={() => adjust(step)}
          >
            +
          </button>
        </div>
        <div className={s.tools}>
          <span aria-live="polite">
            {valid(shown) ? shown + unit : "Enter reading"}
          </span>
          <button
            type="button"
            aria-label="Reverse sign"
            disabled={!valid(value) || Number(value) === 0}
            onClick={() =>
              update(
                value.startsWith("-")
                  ? value.slice(1)
                  : "-" + value.replace(/^\+/, ""),
              )
            }
          >
            ± Sign
          </button>
          <button type="button" onClick={() => update("0")}>
            Set zero
          </button>
        </div>
      </div>
      <p id={details}>
        {canTilt
          ? "Drag either end to tilt, or tap the reading to edit."
          : "Enter the distance shown on the instrument."}{" "}
        Use + or − for 0.01 steps.
      </p>
      {value && !valid(value) && (
        <p role="alert" className={s.invalid}>
          Enter a decimal reading such as 0 or −0.25.
        </p>
      )}
      <label className={s.verify}>
        <input
          type="checkbox"
          disabled={!valid(value) || preview !== null}
          checked={!!reading?.confirmation}
          onChange={(e) =>
            onChange({
              confirmation: e.target.checked
                ? estimated
                  ? "centered"
                  : "engineer"
                : "",
            })
          }
        />
        <span>
          I verified this reading on the level at the marked corner in the
          direction shown.
        </span>
      </label>
    </div>
  );
}
