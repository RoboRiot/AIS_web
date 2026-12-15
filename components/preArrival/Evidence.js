/* eslint-disable @next/next/no-img-element -- private image previews never go through an image optimization endpoint */
import { useId, useState } from "react";
import s from "./check.module.css";

async function jpeg(file, level) {
  if (
    !file ||
    file.size > 20 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)
  )
    throw Error("Choose a photo under 20 MB.");
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw Error(
      "This photo could not be opened. Try a JPEG or take another photo.",
    );
  });
  try {
    if (Math.min(image.width, image.height) < 64)
      throw Error("Choose a larger photo.");
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d");
    // Reserve space for eight level close-ups plus the four site views.
    const limit = level ? 47000 : 108000;
    for (const max of level
      ? [800, 640, 540, 440, 360, 300, 240]
      : [1440, 1200, 1024, 840, 720, 600, 480, 400]) {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      canvas.width = Math.round(scale * image.width);
      canvas.height = Math.round(scale * image.height);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      if (Math.min(canvas.width, canvas.height) < 64) break;
      const dataUrl = canvas.toDataURL("image/jpeg", max < 480 ? 0.7 : 0.8);
      if (dataUrl.length <= limit) return dataUrl;
    }
    throw Error("Use a smaller photo and try again.");
  } finally {
    image.close();
  }
}
export default function Evidence({
  slot,
  photo,
  onChange,
  onBusy,
  disabled,
  level = false,
}) {
  const [error, setError] = useState(""),
    [working, setWorking] = useState(false);
  const id = useId();
  async function select(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setWorking(true);
    onBusy(true);
    setError("");
    try {
      await onChange({
        key: slot.key,
        label: slot.label,
        dataUrl: await jpeg(file, level),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
      onBusy(false);
    }
  }
  return (
    <section className={s.evidence}>
      {!level && <strong>{slot.label}</strong>}
      {slot.hint && <p>{slot.hint}</p>}
      {photo && (
        <details>
          <summary>
            <img alt="" src={photo.dataUrl} /> Photo added · View full image
          </summary>
          <img alt={slot.label} src={photo.dataUrl} />
        </details>
      )}
      {working ? (
        <p role="status">
          {level ? "Checking the vial on this device…" : "Preparing image…"}
        </p>
      ) : (
        <div className={s.actions}>
          {[true, false].map((camera) => (
            <div key={String(camera)} className={s.file}>
              <input
                type="file"
                accept="image/*"
                capture={camera ? "environment" : undefined}
                disabled={disabled}
                id={id + camera}
                onChange={select}
                aria-label={
                  (camera ? "Take photo of " : "Choose file for ") + slot.label
                }
              />
              <label
                className={camera ? s.camera : s.secondary}
                htmlFor={id + camera}
              >
                {camera ? (
                  <>
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M3 6h4l2-3h6l2 3h4v14H3z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    {photo ? "Retake" : "Take photo"}
                  </>
                ) : (
                  "Choose file"
                )}
              </label>
            </div>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className={s.alert}>
          {error}
        </p>
      )}
    </section>
  );
}
