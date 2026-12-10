/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { loadDesigns, updateDesigns } from "../utils/merchandising.server";

const defaults = { name: "", background: "#ffffff", text: "#171717", gap: 16, radius: 12 };

export async function loader({ request }) {
  const { admin } = await authenticate.admin(request);
  const { designs, digest } = await loadDesigns(admin);
  return { designs, digest };
}

export async function action({ request }) {
  const { admin } = await authenticate.admin(request);
  try {
    const result = await updateDesigns(admin, await request.formData());
    return Response.json(result, { status: result.error ? 400 : 200 });
  } catch (error) {
    if (error instanceof Response) throw error;
    return Response.json({ error: "Shopify couldn't save your design. Try again." }, { status: 503 });
  }
}

export default function SavedDesigns() {
  const { designs, digest } = useLoaderData();
  const fetcher = useFetcher();
  const [selected, select] = useState("");
  const current = Object.hasOwn(designs, selected) ? designs[selected] : defaults;
  const busy = fetcher.state !== "idle";
  useEffect(() => {
    if (selected && !Object.hasOwn(designs, selected)) select("");
  }, [designs, selected]);
  return <s-page heading="Saved designs">
    <s-section heading="Use the same design on another page">
      <s-paragraph>Save colors, spacing, and corner radius. In the theme editor, paste its design code into a Carousel Slider or Shoppable Video block. Changes apply to every block using that code.</s-paragraph>
      <label>Design <select value={selected} onChange={event => select(event.target.value)}>
        <option value="">Create a design</option>
        {Object.entries(designs).map(([code, design]) => <option key={code} value={code}>{design.name}</option>)}
      </select></label>
      {selected && <p><label>Design code <input value={selected} readOnly onFocus={event => event.target.select()} /></label></p>}
      <fetcher.Form key={selected || digest || "new"} method="post">
        <input type="hidden" name="digest" value={digest || ""} />
        <input type="hidden" name="code" value={selected} />
        <p><label>Name <input name="name" required maxLength={48} defaultValue={current.name} /></label></p>
        <p><label>Background <input type="color" name="background" defaultValue={current.background} /></label>{" "}
          <label>Text <input type="color" name="text" defaultValue={current.text} /></label></p>
        <p><label>Card gap (px) <input type="number" name="gap" min={8} max={32} required defaultValue={current.gap} /></label>{" "}
          <label>Corner radius (px) <input type="number" name="radius" min={0} max={24} required defaultValue={current.radius} /></label></p>
        <button type="submit" name="intent" value="save" disabled={busy}>Save design</button>
        {selected && <button type="submit" name="intent" value="remove" formNoValidate disabled={busy}>Remove design</button>}
      </fetcher.Form>
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}
      {fetcher.data?.ok && <s-banner tone="success">{fetcher.data.code
        ? <>Design saved. Use this code in the theme editor <input aria-label="Saved design code" value={fetcher.data.code} readOnly onFocus={event => event.target.select()} /></>
        : "Design removed."}</s-banner>}
    </s-section>
  </s-page>;
}
