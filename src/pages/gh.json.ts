// GitHub card data, kept out of the page and fetched on intent. `days` run consecutively from `first`.
import { getActivity, getContributions } from "../data/github";

export async function GET() {
  const gh = await getContributions();
  const activity = await getActivity();
  const body = {
    first: gh?.days[0]?.date ?? null,
    days: gh?.days.map((d) => [d.count, d.level]) ?? [],
    byDay: activity?.byDay ?? {},
    byLang: Object.fromEntries((activity?.langs ?? []).map((l) => [l.name, l.repos])),
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}
