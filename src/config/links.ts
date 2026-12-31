export const FEMA = "https://msc.fema.gov/portal/search";
export const PARCELS = "https://maps.nashville.gov/ParcelViewer/";
export const ASSESSOR = "https://www.padctn.org";

export interface ToolLink {
  label: string;
  url: string;
}

export const arvCompRules =
  "Start within half a mile, sold in the last 6 months, and within 10 percent of your square feet. If there are too few, widen one at a time, to 1 mile, 12 months and 20 percent. Use homes that are already renovated and as close to yours as you can find. When comps disagree, use the lower number.";

export interface ToolGroup {
  id: string;
  title: string;
  links: ToolLink[];
  folded?: boolean;
}

export const toolGroups: ToolGroup[] = [
  {
    id: "arv",
    title: "Find the ARV",
    links: [
      { label: "PropStream, run sold comps (needs your own account)", url: "https://www.propstream.com" },
      { label: "Zillow, houses on the market", url: "https://www.zillow.com/nashville-tn/" },
    ],
  },
  {
    id: "deal",
    title: "Find a deal",
    links: [
      { label: "Mevlo, off-market houses from wholesalers", url: "https://mevlo.com" },
    ],
  },
  {
    id: "check",
    title: "Check the house (first two are for Nashville and Davidson County only)",
    links: [
      { label: "Property assessor, the real square footage", url: ASSESSOR },
      { label: "Parcel Viewer, zoning and overlays", url: PARCELS },
      { label: "FEMA flood map", url: FEMA },
    ],
  },
  {
    id: "permits",
    title: "Permits and contractors",
    links: [
      { label: "Metro Nashville ePermits", url: "https://epermits.nashville.gov" },
      { label: "Rules for a second small house (DADU)", url: "https://www.nashville.gov/departments/codes/construction-and-permits/building-permits-central/detached-accessory-dwelling-unit" },
      { label: "Check a contractor's license", url: "https://verify.tn.gov" },
    ],
  },
  {
    id: "lender",
    title: "What to ask your lender",
    folded: true,
    links: [
      { label: "What are the rate and the points? How much do I put down? Do you fund all of the rehab? Is interest on the whole loan or only what I have drawn? What does a draw cost and how fast is it paid? What does an extension cost and how long is it? Do you check credit? What do you need to approve a draw?", url: "" },
    ],
  },
];

export const arvGroupId = "arv";
