import { useEffect, useState } from "react";
import {
  PrivatePage,
  privateProps,
  send,
} from "../../components/preArrival/PrivatePage";
import s from "../../components/preArrival/check.module.css";
export function getServerSideProps(context) {
  return privateProps(context);
}
export default function Report({ preview }) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true,
      objectUrl;
    const token = window.location.hash.slice(1);
    if (!/^[a-f0-9]{32}\.[\w-]{43}$/.test(token)) {
      setError("Open the full private report link from AIS.");
      return;
    }
    send({ action: "pdf", id: token.split(".")[0], token })
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return (
    <PrivatePage preview={preview}>
      <main className={s.start}>
        <div className={s.eyebrow}>Advanced Imaging Services</div>
        <h1>Preliminary site check</h1>
        {error ? (
          <p role="alert">{error}</p>
        ) : url ? (
          <>
            <p>
              This approved report contains private site details. Share it only
              with the project team.
            </p>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className={s.primary}
            >
              Open approved PDF ↗
            </a>
            <a
              href={url}
              download="AIS-preliminary-site-check.pdf"
              className={s.secondary}
            >
              Download PDF
            </a>
          </>
        ) : (
          <p role="status">Preparing the approved PDF…</p>
        )}
      </main>
    </PrivatePage>
  );
}
