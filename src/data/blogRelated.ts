/**
 * "Related guides" under a blog post: the request category the guide leads to
 * and up to three sibling posts. Hand-picked so posts that share a topic link
 * to each other and to their /requests/category page (internal links help
 * Google find and rank them). Posts not listed here show no block.
 */
export const BLOG_RELATED: Record<string, { category?: string; posts: string[] }> = {
  "how-to-donate-furniture-india": { category: "furniture", posts: ["what-to-do-with-old-items-india", "how-to-organise-item-donation-drive-india", "how-to-verify-ngo-before-donating-india"] },
  "how-to-donate-wheelchairs-india": { category: "medical-aid", posts: ["how-to-donate-loved-ones-belongings-india", "what-to-do-with-old-items-india", "how-to-verify-ngo-before-donating-india"] },
  "what-to-do-with-old-items-india": { category: "household", posts: ["how-to-donate-furniture-india", "where-to-donate-old-toys-india", "how-to-donate-old-shoes-india"] },
  "how-to-help-ngo-without-money-india": { posts: ["register-your-ngo-on-causekind-india", "how-to-donate-to-verified-ngo-online-india", "how-to-organise-item-donation-drive-india"] },
  "what-to-donate-each-month-india": { category: "relief", posts: ["how-to-donate-blankets-india", "monsoon-giving-most-neglected-season", "what-students-need-in-january-and-february"] },
  "how-to-donate-books-india": { category: "education", posts: ["what-students-need-in-january-and-february", "donating-laptops-to-students-india", "the-ripple-effect-of-opportunity"] },
  "how-to-donate-loved-ones-belongings-india": { category: "clothing", posts: ["how-to-donate-wheelchairs-india", "how-to-donate-furniture-india", "complete-guide-donating-clothes-india"] },
  "how-to-donate-sports-equipment-india": { category: "sports", posts: ["how-to-donate-books-india", "how-to-organise-item-donation-drive-india", "what-to-do-with-old-items-india"] },
  "how-to-donate-kitchen-utensils-india": { category: "household", posts: ["what-to-do-with-old-items-india", "how-to-donate-furniture-india", "how-to-donate-blankets-india"] },
  "how-to-organise-item-donation-drive-india": { category: "relief", posts: ["how-to-help-ngo-without-money-india", "how-to-donate-blankets-india", "what-to-donate-each-month-india"] },
  "safely-wipe-and-donate-smartphones-laptops": { category: "electronics", posts: ["how-to-erase-personal-data-before-donation-india", "donating-laptops-to-students-india", "acceptable-condition-donated-devices-india"] },
  "how-to-erase-personal-data-before-donation-india": { category: "electronics", posts: ["how-to-donate-laptops-electronics-india", "donating-laptops-to-students-india", "acceptable-condition-donated-devices-india"] },
  "the-ripple-effect-of-opportunity": { category: "education", posts: ["how-to-donate-books-india", "donating-laptops-to-students-india", "how-to-help-ngo-without-money-india"] },
  "how-to-donate-blankets-india": { category: "relief", posts: ["what-to-donate-each-month-india", "monsoon-giving-most-neglected-season", "how-to-organise-item-donation-drive-india"] },
  "how-to-donate-to-verified-ngo-online-india": { posts: ["how-to-verify-ngo-before-donating-india",  "sahas-charitable-trust-campaigns",  "check-fundraisers-in-india-before-you-give"] },
  "sahas-charitable-trust-campaigns": { posts: ["decoding-section-80g",  "how-to-donate-to-verified-ngo-online-india",  "monetary-versus-in-kind-donation-india"] },
  "register-your-ngo-on-causekind-india": { posts: ["how-to-organise-item-donation-drive-india",  "how-to-verify-ngo-before-donating-india",  "how-to-help-ngo-without-money-india"] },
  "check-fundraisers-in-india-before-you-give": { posts: ["how-to-verify-ngo-before-donating-india",  "how-to-donate-to-verified-ngo-online-india",  "monetary-versus-in-kind-donation-india"] },
  "decoding-section-80g": { posts: ["sahas-charitable-trust-campaigns",  "how-to-donate-to-verified-ngo-online-india",  "monetary-versus-in-kind-donation-india"] },
  "how-to-verify-ngo-before-donating-india": { posts: ["how-to-donate-to-verified-ngo-online-india",  "check-fundraisers-in-india-before-you-give",  "register-your-ngo-on-causekind-india"] },
  "monetary-versus-in-kind-donation-india": { posts: ["how-to-donate-to-verified-ngo-online-india",  "sahas-charitable-trust-campaigns",  "check-fundraisers-in-india-before-you-give"] },
  "where-to-donate-stationery-india": { category: "education", posts: ["how-to-donate-books-india",  "what-students-need-in-january-and-february",  "how-to-organise-item-donation-drive-india"] },
  "where-to-donate-old-toys-india": { posts: ["what-to-do-with-old-items-india",  "how-to-donate-books-india",  "5-things-you-can-donate-right-now"] },
  "how-to-donate-old-shoes-india": { category: "clothing", posts: ["complete-guide-donating-clothes-india",  "monsoon-giving-most-neglected-season",  "how-to-prepare-clothes-for-donation-india"] },
  "from-clutter-to-impact": { posts: ["5-things-you-can-donate-right-now",  "why-people-dont-donate-behavioural-science-india",  "what-to-do-with-old-items-india"] },
  "5-things-you-can-donate-right-now": { posts: ["from-clutter-to-impact",  "the-last-chapter-causekind-impact-story",  "where-to-donate-old-toys-india"] },
  "why-people-dont-donate-behavioural-science-india": { posts: ["urban-india-donate-one-item-per-month-impact",  "5-things-you-can-donate-right-now",  "from-clutter-to-impact"] },
  "urban-india-donate-one-item-per-month-impact": { posts: ["why-people-dont-donate-behavioural-science-india",  "the-last-chapter-causekind-impact-story",  "5-things-you-can-donate-right-now"] },
  "the-last-chapter-causekind-impact-story": { posts: ["the-ripple-effect-of-opportunity",  "why-people-dont-donate-behavioural-science-india",  "how-to-donate-loved-ones-belongings-india"] },
  "ultimate-guide-in-kind-donations-india": { posts: ["benefits-of-in-kind-donations-india",  "monetary-versus-in-kind-donation-india",  "the-ripple-effect-of-opportunity"] },
  "complete-guide-donating-clothes-india": { category: "clothing", posts: ["where-to-donate-clothes-near-me-india",  "how-to-prepare-clothes-for-donation-india",  "what-clothes-should-not-be-donated-india"] },
  "what-clothes-should-not-be-donated-india": { category: "clothing", posts: ["where-to-donate-clothes-near-me-india",  "how-to-prepare-clothes-for-donation-india",  "what-happens-after-clothes-are-donated-india"] },
  "how-to-prepare-clothes-for-donation-india": { category: "clothing", posts: ["where-to-donate-clothes-near-me-india",  "what-clothes-should-not-be-donated-india",  "how-to-donate-old-shoes-india"] },
  "what-happens-after-clothes-are-donated-india": { category: "clothing", posts: ["where-to-donate-clothes-near-me-india",  "complete-guide-donating-clothes-india",  "the-last-chapter-causekind-impact-story"] },
  "where-to-donate-clothes-near-me-india": { category: "clothing", posts: ["complete-guide-donating-clothes-india",  "how-to-prepare-clothes-for-donation-india",  "how-to-donate-old-shoes-india"] },
};
