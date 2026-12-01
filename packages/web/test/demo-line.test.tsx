import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DemoLine, SOURCE_URL } from "../src/demo/DemoLine";

// The demo's top line ends with its version, linked (siteversion.03; siteversion step 02, AC-01).

const lastLink = (html: string): { text: string; attrs: string } => {
  const links = [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)];
  const last = links[links.length - 1];
  return { attrs: last?.[1] ?? "", text: last?.[2] ?? "" };
};

describe("the demo's top line", () => {
  it("ends with the version, linked to its release in a new tab", () => {
    const url = `${SOURCE_URL}/releases/tag/v0.1.5`;
    const { text, attrs } = lastLink(renderToStaticMarkup(<DemoLine version="0.1.5" url={url} />));
    expect(text).toBe("v0.1.5");
    expect(attrs).toContain(`href="${url}"`);
    expect(attrs).toContain('target="_blank"');
    expect(attrs).toContain('rel="noopener"');
  });

  it("with no version given says dev, linked to the main branch", () => {
    const { text, attrs } = lastLink(renderToStaticMarkup(<DemoLine />));
    expect(text).toBe("dev");
    expect(attrs).toContain(`href="${SOURCE_URL}/tree/main"`);
  });
});
