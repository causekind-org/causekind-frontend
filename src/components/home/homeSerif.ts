import { Source_Serif_4 } from "next/font/google";

/**
 * The home page's heading face. Loaded here and not in the layout, so the other pages, which
 * draw everything in Plus Jakarta Sans, no longer download it. `.ck-home-page` (styles.css)
 * reads the variable, so this class must sit on that same element.
 */
export const homeSerif = Source_Serif_4({
  variable: "--font-ck-home-serif",
  subsets: ["latin"],
  // Italic too: the home sections' italic serif lines (formerly Fraunces) use it.
  style: ["normal", "italic"],
});
