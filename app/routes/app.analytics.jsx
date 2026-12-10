import { Form, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { getPlacementReport } from "../utils/analytics.server";
import { components, liveBlockHandles } from "../utils/component-library";

const periodOptions = [7, 30, 90];
const names = Object.assign(Object.fromEntries(components.map(item => [item.handle, item.name])), {
  "slider-main": "Carousel Slider", best_sellers: "Best Sellers", related_products: "Related Products",
});
for (const [component, block] of Object.entries(liveBlockHandles)) names[block] = names[component];

export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  const requested = Number(new URL(request.url).searchParams.get("days"));
  const days = periodOptions.includes(requested) ? requested : 30;
  const placements = await getPlacementReport(session.shop, days);
  return { days, placements };
}

export default function CarouselAnalytics() {
  const { days, placements } = useLoaderData();
  const totals = placements.reduce((sum, item) => ({
    impressions: sum.impressions + item.impressions,
    clicks: sum.clicks + item.clicks,
    cartAdds: sum.cartAdds + item.cartAdds,
  }), { impressions: 0, clicks: 0, cartAdds: 0 });

  return <s-page heading="Carousel performance">
    <s-section heading="Published storefront activity">
      <s-paragraph>See which placements shoppers view, click, and use to add products to their carts. Reporting includes visitors who allow analytics.</s-paragraph>
      <Form method="get">
        <label>Reporting period <select name="days" defaultValue={days}>
          {periodOptions.map(period => <option key={period} value={period}>Last {period} days</option>)}
        </select></label>{" "}<s-button type="submit">Apply</s-button>
      </Form>
      <s-paragraph>{totals.impressions.toLocaleString()} impressions · {totals.clicks.toLocaleString()} product clicks · {totals.cartAdds.toLocaleString()} successful cart adds</s-paragraph>
    </s-section>
    <s-section heading="Carousel placements">
      {placements.length ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", textAlign: "start", borderSpacing: "0.75rem" }}>
            <thead><tr><th scope="col">Carousel</th><th scope="col">Example page</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">Cart adds</th></tr></thead>
            <tbody>{placements.map(item => <tr key={item.id}>
              <th scope="row" style={{ textAlign: "start" }}>{names[item.layout] || item.layout}<br /><small>{item.id}</small></th>
              <td>{item.page || "—"}</td><td>{item.impressions.toLocaleString()}</td>
              <td>{item.clicks.toLocaleString()}</td><td>{item.cartAdds.toLocaleString()}</td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <s-paragraph>Placements appear after shoppers with analytics consent interact with a published carousel. <s-link href="/app">Add a carousel</s-link></s-paragraph>}
    </s-section>
  </s-page>;
}
