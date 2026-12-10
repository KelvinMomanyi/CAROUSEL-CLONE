/* eslint-disable react/prop-types */
import { useEffect, useRef } from "react";

export default function ThemeEditorHandoff({ fetcher }) {
  const { data, state } = fetcher;
  const handled = useRef(null);

  useEffect(() => {
    if (state !== "idle" || !data?.editorUrl || data === handled.current) return;
    handled.current = data;
    try {
      window.open(data.editorUrl, "_top");
    } catch {
      // The link below also works when the browser requires a fresh click.
    }
  }, [data, state]);

  return state === "idle" && data?.editorUrl
    ? <s-link href={data.editorUrl} target="_top">Continue to theme editor</s-link>
    : null;
}
