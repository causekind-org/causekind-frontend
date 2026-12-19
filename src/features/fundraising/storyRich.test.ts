import { describe, expect, it } from "vitest";
import { htmlToStory, pastedHtmlToStory, storyToHtml } from "./storyRich";

const URL = "https://bucket.s3.ap-south-1.amazonaws.com/campaign-story/7/0f8fad5b-d9cb-469f-a165-70867728950e.jpg";

const roundTrip = (story: string) => {
  const div = document.createElement("div");
  div.innerHTML = storyToHtml(story);
  return htmlToStory(div);
};

describe("pasting into the story", () => {
  it("keeps ChatGPT's headings, bold text and lists", () => {
    const html = `<h3>When Everything Changed</h3><p>Aarav was <strong>always</strong> cheerful.</p>
      <ul><li><p>tired</p></li><li><p>often <strong>sick</strong></p></li></ul><ol><li>Tests</li><li>Treatment</li></ol>`;
    expect(pastedHtmlToStory(html)).toBe(
      "## When Everything Changed\n\nAarav was **always** cheerful.\n\n- tired\n- often **sick**\n\n1. Tests\n2. Treatment");
  });

  it("reads Google Docs (a normal-weight <b> around everything) and Word's bold spans", () => {
    const docs = `<b style="font-weight:normal" id="docs-internal-guid-1"><p><span style="font-weight:700">Help</span><span style="font-weight:400"> Aarav</span></p></b>`;
    expect(pastedHtmlToStory(docs)).toBe("**Help** Aarav");
    const word = `<p class="MsoNormal"><span style="font-weight:bold">Urgent</span> appeal</p>`;
    expect(pastedHtmlToStory(word)).toBe("**Urgent** appeal");
  });

  it("drops scripts, styles, links and outside images", () => {
    const html = `<p>Hello<script>alert(1)</script></p><style>p{}</style><p><a href="https://x.example">link text</a></p><img src="https://evil.example/t.png"><figure data-photo="https://evil.example/t.png"></figure>`;
    expect(pastedHtmlToStory(html)).toBe("Hello\n\nlink text");
  });

  it("keeps the line breaks inside a paragraph", () => {
    expect(pastedHtmlToStory("<p>Line one<br>Line two</p>")).toBe("Line one\nLine two");
  });
});

describe("the editor shows and saves the stored story unchanged", () => {
  it.each([
    "Plain words.",
    "We never imagined.\n\n## When Everything Changed\n\nAarav was **always** cheerful.",
    `Before\n\n![Aarav at home](${URL})\n\nAfter`,
    "- one\n- **two**\n\n1. first\n2. second",
    "First line\nsecond line",
  ])("%s", (story) => {
    expect(roundTrip(story)).toBe(story);
  });
});
