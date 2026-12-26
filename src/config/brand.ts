/**
 * Everything about the business in one place. To rename it, change this file, replace the files in
 * public/logo with the same names, then run `npm run images`.
 */
export const brand = {
  name: "M&B Development",
  /** Goes under the icon on a phone's home screen, where there is room for about 12 letters. */
  shortName: "M&B Flip",
  description:
    "House flip calculators for our students. See your profit, the cash you need, the rehab cost and the most you should pay, then download it all as a PDF.",
  logo: {
    horizontal: "/logo/logo-horizontal.svg?v=2",
    horizontalWhite: "/logo/logo-horizontal-white.svg?v=2",
    mark: "/logo/mark.svg?v=2",
    forPdf: "/logo/logo-horizontal-white.png",
    /** How big the horizontal logo is on screen. Update the width if a new logo has a different shape. */
    width: 209,
    height: 40,
  },
  contacts: [
    { name: "Bishoy", phone: "615-336-9846" },
    { name: "Mark", phone: "615-554-1033" },
  ],
  social: [
    { app: "Instagram", handle: "@developmentbymb", url: "https://www.instagram.com/developmentbymb/" },
    { app: "TikTok", handle: "@developmentbymb", url: "https://www.tiktok.com/@developmentbymb" },
  ],
  colors: { navy: "#101012", gold: "#F2AA3B", white: "#FFFFFF" },
} as const;

export const disclaimer =
  "Estimates only. Confirm loan terms, taxes and closing costs with your lender, title company and tax adviser.";
