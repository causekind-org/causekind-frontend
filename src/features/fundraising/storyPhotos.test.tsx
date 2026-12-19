import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { plainStory, storyBlocks, storyPhotos } from "./storyText";
import { StoryBody } from "./storyPhotos";

const URL = "https://bucket.s3.ap-south-1.amazonaws.com/campaign-story/7/0f8fad5b-d9cb-469f-a165-70867728950e.jpg";
const STORY = `Riya is in class 9.\n\n![Riya at her desk](${URL})\nThe fees are due in June.`;

describe("story photos", () => {
  it("splits a story into text and photos, in order", () => {
    expect(storyBlocks(STORY)).toEqual([
      { kind: "text", text: "Riya is in class 9." },
      { kind: "photo", url: URL, alt: "Riya at her desk" },
      { kind: "text", text: "The fees are due in June." },
    ]);
    expect(storyPhotos(STORY)).toEqual([{ url: URL, alt: "Riya at her desk" }]);
    expect(plainStory(STORY)).toBe("Riya is in class 9.\n\nThe fees are due in June.");
  });

  it("treats any other link as plain text, never as a picture", () => {
    const outside = "![x](https://evil.example/track.png)";
    expect(storyBlocks(outside)).toEqual([{ kind: "text", text: outside }]);
    render(<StoryBody story={outside} />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("draws the photo with its description", () => {
    render(<StoryBody story={STORY} />);
    expect(screen.getByRole("img", { name: "Riya at her desk" }).getAttribute("src")).toBe(URL);
    expect(screen.getByText("The fees are due in June.")).toBeTruthy();
  });
});
