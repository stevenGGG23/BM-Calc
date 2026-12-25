/**
 * Everything about the business in one place. To rename it, change this file, replace the files in
 * public/logo with the same names, then run `npm run images`.
 */
export const brand = {
  name: "BM Renovations",
  shortName: "BM Flip",
  description:
    "Free house flip calculators. See your profit, the cash you need, the rehab cost and the most you should pay, then download it all as a PDF.",
  logo: {
    horizontal: "/logo/logo-horizontal.svg",
    horizontalWhite: "/logo/logo-horizontal-white.svg",
    mark: "/logo/mark.svg",
    forPdf: "/logo/logo-horizontal-white.png",
  },
  contacts: [
    { name: "Bishoy", phone: "615-336-9846" },
    { name: "Mark", phone: "615-554-1033" },
  ],
  social: [
    { app: "Instagram", handle: "@developmentbymb", url: "https://www.instagram.com/developmentbymb/" },
    { app: "TikTok", handle: "@developmentbymb", url: "https://www.tiktok.com/@developmentbymb" },
  ],
  colors: { navy: "#16324F", white: "#FFFFFF" },
} as const;

export const disclaimer =
  "Estimates only. Confirm loan terms, taxes and closing costs with your lender, title company and tax adviser.";
