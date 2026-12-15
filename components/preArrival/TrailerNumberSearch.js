import { useId, useMemo, useRef } from "react";
import {
  buildTrailerSearch,
  displayNumber,
  numberQuery,
} from "./trailerNumberSearch.cjs";
import styles from "./TrailerNumberSearch.module.css";

export default function TrailerNumberSearch({
  fleet,
  value,
  onChange,
  onSelect,
  failed = false,
  compact = false,
  selected = null,
  children,
}) {
  const search = useMemo(() => buildTrailerSearch(fleet), [fleet]);
  const matches = useMemo(() => search(value), [value, search]);
  const digits = numberQuery(value);
  const exact = !!digits && digits === numberQuery(matches[0]?.number);
  const visible = compact ? (value.trim() ? matches.slice(0, 5) : []) : matches;
  const input = useRef(null);
  const results = useRef(null);
  const status = useId();
  const field = useId();
  const loading = !fleet && !failed;
  function keys(event) {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey
    )
      return;
    const list = results.current;
    if (event.key === "Escape") {
      event.preventDefault();
      onChange("");
      input.current?.focus();
      return;
    }
    if (!list?.children.length) return;
    const inSearch = event.target === input.current;
    if (
      event.key === "Enter" &&
      inSearch &&
      (exact || (value.trim() && matches.length === 1))
    ) {
      event.preventDefault();
      onSelect(matches[0]);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const down = event.key === "ArrowDown";
      const focus = inSearch
        ? down
          ? list.firstElementChild
          : list.lastElementChild
        : down
          ? event.target.nextElementSibling
          : event.target.previousElementSibling;
      event.preventDefault();
      (focus || input.current)?.focus();
    }
  }
  return (
    <>
      {children?.(matches)}
      <div className={styles.search} onKeyDown={keys}>
        <label htmlFor={field}>
          {compact ? "Trailer number" : "Trailer number or system"}
        </label>
        <input
          id={field}
          ref={input}
          type="search"
          autoComplete="off"
          aria-describedby={status}
          value={value}
          placeholder={
            compact ? "Trailer number" : "Try 9, 47 or a scanner model"
          }
          onChange={(e) => onChange(e.target.value)}
        />
        <span role="status" id={status} className={styles.status}>
          {loading
            ? "Loading fleet…"
            : failed
              ? "Trailer list unavailable."
              : selected
                ? "Selected " +
                  displayNumber(selected.number) +
                  " · " +
                  (selected.model || selected.name)
                : compact && !value.trim()
                  ? "Enter a number to see matches."
                  : !matches.length
                    ? "No matching trailer. Check the number or name."
                    : exact
                      ? "Exact match · " + displayNumber(matches[0].number)
                      : (visible.length < matches.length
                          ? "Showing " + visible.length + " of "
                          : "") +
                        matches.length +
                        (matches.length === 1 ? " match" : " matches")}
        </span>
        {!selected && !failed && visible.length > 0 && (
          <div
            className={styles.results}
            ref={results}
            role="group"
            aria-label="Matching trailers"
          >
            {visible.map((row, i) => (
              <button
                className={styles.result}
                data-exact={i === 0 && exact}
                key={row.id}
                type="button"
                onClick={() => onSelect(row)}
              >
                <strong>{displayNumber(row.number)}</strong>
                <span>
                  {row.model || "Model not listed"}
                </span>
                <b aria-hidden="true">›</b>
              </button>
            ))}
          </div>
        )}
        {!failed && value && !matches.length && fleet && (
          <button
            type="button"
            className={styles.clear}
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
          >
            Clear search
          </button>
        )}
      </div>
    </>
  );
}
