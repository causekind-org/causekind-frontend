import type { FundraiserCard, FundraiserDetail } from "@/lib/api";
import { PHOTO_LINE } from "./storyText";

// These local uploads belong to the staging demo only. Leave real uploads untouched.
export const stagingHost = "staging.causekind.com";
export const stagingPhotos = new Map([
  ["6f3850e9-c625-4e4b-bc88-140afd45ccf0.webp", "A woman and a child in a hospital room"],
  ["ccde773a-2444-4692-b62e-9a6de840531d.webp", "A man sitting beside a child in a hospital bed"],
  ["60cefe5b-c266-4425-92aa-7721df6e6567.webp", "A man holding a child’s hand at the bedside"],
]);
const local = "http://localhost:8080/local-uploads/";
const originalCover = local + "campaign-covers/52/fcd59b83-a00b-41b1-968c-0a8c964f9838.webp";
const storyFolder = "campaign-story/52/";
const preview = "https://" + stagingHost + "/api/staging/" + storyFolder;
const coverFile = "6f3850e9-c625-4e4b-bc88-140afd45ccf0.webp";

export function isIllustrativePhoto(url?: string | null) {
  return !!url && url.startsWith(preview) && stagingPhotos.has(url.slice(preview.length));
}

export function stagingCard(card: FundraiserCard, host: string): FundraiserCard {
  if (host !== stagingHost || card.id !== 52 || card.coverUrl !== originalCover) return card;
  return { ...card, coverUrl: preview + coverFile, coverAltText: "Illustrative image. " + stagingPhotos.get(coverFile) };
}

export function stagingDetail(detail: FundraiserDetail, host: string): FundraiserDetail {
  if (host !== stagingHost || detail.card.id !== 52) return detail;
  const story = detail.story?.split("\n").map(line => {
    const url = PHOTO_LINE.exec(line.trim())?.[2];
    if (!url?.startsWith(local + storyFolder)) return line;
    const file = url.slice((local + storyFolder).length);
    const caption = stagingPhotos.get(file);
    return caption ? `![Illustrative image. ${caption}](${preview}${file})` : line;
  }).join("\n") ?? null;
  return { ...detail, card: stagingCard(detail.card, host), story };
}
