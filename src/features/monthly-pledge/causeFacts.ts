import type { CauseSlug } from "./causes";

/**
 * "Why this matters" figures (owner, 2026-12-24). Every one was read on `checkedOn` in the source named,
 * or in the copy noted beside it; none comes from memory or a search summary. A cause with no checked figure is left out
 * and its page simply shows no facts. To add one: open the source, copy the figure and its year, link it.
 */
export type CauseFact = {
  /** The figure as shown, e.g. "36%". */
  figure: string;
  /** Finishes the sentence the figure starts. */
  text: string;
  /** Publisher and the year of the data. */
  source: string;
  href: string;
  checkedOn: string;
};

const checkedOn = "2026-12-24";
const lasi = { source: "Longitudinal Ageing Study in India, 2017–18", href: "https://iipsindia.ac.in/sites/default/files/LASI_India_Executive_Summary_0.pdf", checkedOn };
const mospi = { source: "Ministry of Statistics, from Census 2011", href: "https://www.mospi.gov.in/sites/default/files/publication_reports/Disabled_persons_in_India_2016.pdf", checkedOn };
// The release text was read on a mirror (educationforallinindia.com); the link is the ministry's own copy.
const udise = { source: "Ministry of Education, UDISE+ 2025–26", href: "https://pib.gov.in/PressReleasePage.aspx?PRID=2282141", checkedOn };
// The figures were read from the World Bank's data API; the link is its page for the same indicator.
const worldBank = (indicator: string, year: number) => ({ source: `World Bank, ${year} data`, href: `https://data.worldbank.org/indicator/${indicator}?locations=IN`, checkedOn });

export const CAUSE_FACTS: Partial<Record<CauseSlug, CauseFact[]>> = {
  "child-education": [
    { figure: "7.0%", text: "of students in India dropped out at secondary level in 2025–26, down from 8.2% a year before.", ...udise },
    { figure: "51.9%", text: "was the retention rate at secondary level, up from 47.2% a year before.", ...udise },
  ],
  healthcare: [
    { figure: "43.9%", text: "of health spending in India was paid by people from their own pockets.", ...worldBank("SH.XPD.OOPC.CH.ZS", 2023) },
    { figure: "26%", text: "of households surveyed, all with older adults, had any health insurance.", ...lasi },
    { figure: "22%", text: "of people aged 60 and over had high blood pressure that nobody had diagnosed.", ...lasi },
  ],
  "food-hunger": [
    { figure: "35.5%", text: "of children under five in India were too short for their age, a sign of long-term poor nutrition.", ...worldBank("SH.STA.STNT.ZS", 2020) },
    { figure: "31.5%", text: "of children under five weighed too little for their age.", ...worldBank("SH.STA.MALN.ZS", 2020) },
    { figure: "6%", text: "of adults aged 45 and over had to cut the size of their meals in the past year.", ...lasi },
  ],
  "elderly-care": [
    { figure: "24%", text: "of people aged 60 and over had difficulty with at least one basic daily self-care task.", ...lasi },
    { figure: "36%", text: "of people aged 60 and over were widowed.", ...lasi },
    { figure: "6%", text: "of people aged 60 and over lived alone. Among women it was around 9%.", ...lasi },
  ],
  "disability-support": [
    { figure: "2.68 crore", text: "people in India were living with a disability.", ...mospi },
    { figure: "36%", text: "of people with disabilities were in work.", ...mospi },
    { figure: "61%", text: "of children with disabilities aged 5 to 19 were in school or college.", ...mospi },
  ],
  "child-protection": [
    { figure: "1 in 4", text: "young women aged 20 to 24 had been married before they turned 18.",
      source: "UNICEF India, from the National Family Health Survey 2019–21", href: "https://www.unicef.org/india/what-we-do/child-protection", checkedOn },
    { figure: "2.27 lakh", text: "children in need of care and protection were living in institutions.",
      source: "UNICEF India, April 2020 figures", href: "https://www.unicef.org/india/what-we-do/child-labour-exploitation", checkedOn },
    // The ministry's reply to Parliament, read in this news copy.
    { figure: "1,70,895", text: "children were helped in 2024–25 through sponsorship, foster care or after-care.",
      source: "Ministry of Women and Child Development, 2024–25, reported by Devdiscourse", href: "https://www.devdiscourse.com/article/headlines/3523310-surge-in-non-institutional-child-care-in-india-40-rise-in-support", checkedOn },
  ],
  homelessness: [
    { figure: "17.73 lakh", text: "people in India were living without a roof over their heads.",
      source: "Census 2011 figures", href: "https://www.census2011.co.in/houseless.php", checkedOn },
    { figure: "16.1%", text: "of people in India lived on less than $4.20 a day, one of the World Bank's poverty lines.", ...worldBank("SI.POV.LMIC", 2023) },
    { figure: "17.7%", text: "of people were living in poverty when schooling and basic services are counted along with income.", ...worldBank("SI.POV.MPWB", 2022) },
  ],
  "animal-welfare": [
    // The minister's reply to Parliament (March 2022), read in two news copies that agree.
    { figure: "2.03 crore", text: "stray dogs and stray cattle were counted across India.",
      source: "Livestock Census 2019, reported by OrissaPost", href: "https://www.orissapost.com/stray-dog-stray-cattle-population-jumps-past-2-crore-in-india", checkedOn },
    { figure: "5,726", text: "people a year were estimated to die of rabies in India, down from about 20,000 two decades earlier.",
      source: "WHO India, citing a 2024 national estimate", href: "https://www.who.int/india/health-topics/rabies", checkedOn },
  ],
};

export const factsFor = (slug: CauseSlug): CauseFact[] => CAUSE_FACTS[slug] ?? [];
