import { absoluteUrl } from "@/lib/seo";
import { getPublishedProjects } from "@/lib/projects";
import { SERVICE_AREA_PROVINCES, siteConfig } from "@/lib/site";

/**
 * /llms.txt (llmstxt.org): a plain-Markdown guide to the site for AI assistants.
 * Every line restates a page's own approved H1 and meta description; nothing here
 * may add prices, warranties, areas or claims that the pages themselves do not make.
 */
export const dynamic = "force-static";

type Entry = readonly [path: string, name: string, summary: string];

const SERVICES: readonly Entry[] = [
  ["/dam-liners/", "Dam liners and dam lining services", "HDPE, PVC and torch-on dam liners supplied and installed across South Africa."],
  ["/hdpe-dam-lining/", "HDPE dam lining", "UV-resistant 1 mm–2 mm geomembrane liners for farm dams, reservoirs and mining ponds, with welded seams."],
  ["/pvc-dam-lining/", "PVC dam lining", "Flexible PVC dam liners for ponds, steel tanks and small reservoirs."],
  ["/farm-dam-liners/", "Farm dam lining and earth dam liners", "HDPE and PVC liners that stop seepage in irrigation, livestock and borehole dams."],
  ["/mining-dam-liners/", "Mining dam linings", "HDPE linings for mining and industrial process-water containment."],
  ["/reservoir-lining/", "Reservoir lining", "Relining leaking concrete, brick and corrugated steel reservoirs with PVC, HDPE or bitumen systems."],
  ["/torch-on-dam-lining/", "Torch-on dam lining", "Bitumen torch-on lining heat-bonded to cement and rigid dam surfaces."],
  ["/dam-repair-services/", "Leaking dam repair", "Assessment and repair of liner punctures, failed seams and seepage on earth dams, cement dams and reservoirs."],
  ["/concrete-waterproofing/", "Concrete waterproofing", "Bonded torch-on bitumen membranes for reservoirs, cement dams, water tanks, canals and retaining walls."],
  ["/waterproofing/", "Home waterproofing", "Bitumen torch-on roof waterproofing, damp proofing and leak repair for homes in Pretoria and the Overstrand."],
  ["/roof-waterproofing/", "Roof waterproofing and leak repair", "Flat roof waterproofing and roof leak repair for homes."],
  ["/foundation-waterproofing/", "Foundation waterproofing and damp-proofing", "Rising damp, retaining and foundation walls and below-ground damp."],
];

const PRODUCTS: readonly Entry[] = [
  ["/steel-water-storage-tanks/", "Corrugated steel water tanks", "Steel water tank kits from 10 000 L to 100 000 L with prices including VAT, and corrugated steel reservoirs to 500 000 L+ installed."],
  ["/agricultural-water-storage/", "Steel reservoirs and farm water storage", "Galvanised or Aluzinc corrugated steel reservoirs and lined farm dams for irrigation, livestock and borehole storage."],
  ["/pvc-tank-liners/", "PVC tank liners", "Made-to-order 550 or 800 gsm PVC liners for 3 m to 17 m corrugated steel water tanks, priced per size and payable online."],
  ["/shop/", "Damtech shop", "Steel reservoir kits, fish pond tanks and PVC tank liners with prices in rand including VAT."],
];

const GUIDES: readonly Entry[] = [
  ["/dam-lining-cost-south-africa/", "Dam lining cost in South Africa", "What drives cost: liner type and thickness, dam size, site preparation, access and installation."],
  ["/calculators/", "Calculators", "Dam lining area, HDPE and PVC material, steel tank sizing, irrigation demand and rainwater harvesting."],
  ["/faq/", "FAQ", "Dam liner lifespan, costs, repairs, steel tank sizing and waterproofing."],
  ["/blog/", "Guides", "Articles on farm dam liners, leak repair, borehole integration, steel reservoirs and water storage planning."],
];

const AREA_PAGES: readonly Entry[] = [
  ["/pretoria-dam-liners/", "Pretoria", "Dam linings and water storage in Pretoria and Gauteng."],
  ["/johannesburg-dam-liners/", "Johannesburg", "Dam linings in Johannesburg and Gauteng."],
  ["/limpopo-dam-liners/", "Limpopo", "Dam linings in Limpopo."],
  ["/mpumalanga-dam-liners/", "Mpumalanga", "Dam linings in Mpumalanga."],
  ["/north-west-dam-liners/", "North West", "Dam linings in North West."],
  ["/free-state-dam-liners/", "Free State", "Dam linings in the Free State."],
  ["/kwazulu-natal-dam-liners/", "KwaZulu-Natal", "Dam linings in KwaZulu-Natal."],
  ["/northern-cape-dam-liners/", "Northern Cape", "Dam linings in the Northern Cape."],
  ["/eastern-cape-dam-liners/", "Eastern Cape", "Dam linings in the Eastern Cape."],
  ["/western-cape-dam-liners/", "Western Cape", "Dam linings in the Western Cape."],
  ["/overberg-dam-liners/", "Overberg", "Dam linings in the Overberg."],
  ["/waterproofing-overstrand/", "Overstrand waterproofing", "Home waterproofing in Betty's Bay and the Overstrand."],
  ["/waterproofing-pretoria/", "Pretoria waterproofing", "Home waterproofing in Pretoria, Centurion and the eastern suburbs."],
];

const line = ([path, name, summary]: Entry) => `- [${name}](${absoluteUrl(path)}): ${summary}`;

function body(): string {
  const projects = getPublishedProjects().map((p) =>
    line([`/projects/${p.slug}/`, p.title, `${p.serviceType} in ${p.location}.`]),
  );
  return [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.defaultDescription}`,
    "",
    `Damtech Structural Solutions (Pty) Ltd is a South African contractor and supplier. Service area: ${SERVICE_AREA_PROVINCES.join(", ")}. Phone ${siteConfig.phone}, email ${siteConfig.email}. Quotes: ${absoluteUrl("/quote/")}.`,
    "",
    "Prices, lead times and specifications on the linked pages are the current source; quote-based work is priced per site.",
    "",
    "## Services",
    "",
    ...SERVICES.map(line),
    "",
    "## Products",
    "",
    ...PRODUCTS.map(line),
    "",
    "## Guides and tools",
    "",
    ...GUIDES.map(line),
    "",
    "## Project case studies",
    "",
    line(["/projects/", "All projects", "Case studies with sizes and photos."]),
    ...projects,
    "",
    "## Areas",
    "",
    ...AREA_PAGES.map(line),
    "",
    "## Optional",
    "",
    line(["/about-us-waterproofing-company/", "About Damtech", "South African contractor for dam linings, reservoir lining, steel water tanks and waterproofing."]),
    line(["/contact/", "Contact", "Phone, email and enquiry form."]),
    line(["/terms/", "Terms", "Terms for supply-only steel reservoir kits, invoice payment and delivery."]),
    line(["/returns/", "Returns", "Returns accepted only for damaged or incorrect catalogue kits."]),
    "",
  ].join("\n");
}

export function GET(): Response {
  return new Response(body(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
