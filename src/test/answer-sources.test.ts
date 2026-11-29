import { describe, expect, it } from "vitest";
import {
  extractNcertReferencesFromText,
  googleSearchUrl,
  ncertReferencesFromParts,
  ncertReferenceUrl,
} from "@/lib/answer-sources";

describe("answer source controls", () => {
  it("shows only completed official NCERT search results", () => {
    const references = ncertReferencesFromParts([
      {
        type: "tool-ncert_search",
        state: "output-available",
        output: {
          book: "NCERT Class 12 Biology",
          results: [
            { title: "Human Reproduction", url: "https://ncert.nic.in/textbook/pdf/lebo102.pdf", excerpt: "Oogenesis" },
            { title: "Unofficial mirror", url: "https://example.org/lebo102.pdf", excerpt: "not authoritative" },
          ],
        },
      },
      { type: "tool-ncert_search", state: "input-available", output: { results: [{ url: "https://ncert.nic.in/textbook/pdf/lebo102.pdf" }] } },
    ]);

    expect(references).toEqual([
      {
        title: "Human Reproduction",
        url: "https://ncert.nic.in/textbook/pdf/lebo102.pdf",
        excerpt: "Oogenesis",
        book: "NCERT Class 12 Biology",
      },
    ]);
  });

  it("uses opened NCERT text as the highlighted passage and links to its extracted PDF page", () => {
    const references = ncertReferencesFromParts([
      {
        type: "tool-ncert_search",
        state: "output-available",
        output: {
          book: "NCERT Class 12 Biology",
          results: [{ title: "Sexual Reproduction in Flowering Plants", url: "https://ncert.nic.in/textbook/pdf/lebo101.pdf", excerpt: "Search snippet only" }],
        },
      },
      {
        type: "tool-ncert_read",
        state: "output-available",
        output: {
          title: "Sexual Reproduction in Flowering Plants",
          url: "https://ncert.nic.in/textbook/pdf/lebo101.pdf",
          text: "[Page 11]\nThus, a typical angiosperm embryo sac, at maturity, though 8-nucleate is 7-celled.",
        },
      },
    ]);
    const reference = references[0];

    expect(references).toHaveLength(1);
    expect(reference).toEqual({
      title: "Sexual Reproduction in Flowering Plants",
      url: "https://ncert.nic.in/textbook/pdf/lebo101.pdf",
      excerpt: "Thus, a typical angiosperm embryo sac, at maturity, though 8-nucleate is 7-celled.",
      book: "NCERT Class 12 Biology",
      verified: true,
      pdfPage: 11,
    });
    if (!reference) throw new Error("Expected a verified NCERT passage.");
    expect(ncertReferenceUrl(reference)).toBe("https://ncert.nic.in/textbook/pdf/lebo101.pdf#page=11");
  });

  it("moves an NCERT reference line out of answer prose", () => {
    const result = extractNcertReferencesFromText(
      "Polyspermy is prevented after fertilisation.\nNCERT reference: Class 12 Biology → Human Reproduction → Oogenesis [NCERT PDF](https://ncert.nic.in/textbook/pdf/lebo102.pdf)",
    );

    expect(result.text).toBe("Polyspermy is prevented after fertilisation.");
    expect(result.references).toEqual([
      { title: "NCERT PDF", url: "https://ncert.nic.in/textbook/pdf/lebo102.pdf" },
      { title: "NCERT reference", excerpt: "Class 12 Biology → Human Reproduction → Oogenesis" },
    ]);
  });

  it("keeps non-NCERT links visible when extracting mixed source lines", () => {
    const result = extractNcertReferencesFromText(
      "Sources: [NCERT PDF](https://ncert.nic.in/textbook/pdf/lebo102.pdf) · [NTA](https://nta.ac.in/)",
    );

    expect(result.text).toBe("Sources: · [NTA](https://nta.ac.in/)");
    expect(result.references.map((reference) => reference.url)).toEqual([
      "https://ncert.nic.in/textbook/pdf/lebo102.pdf",
    ]);
  });

  it("searches the complete question with all its wording and choices", () => {
    const question = "Q3. In human reproduction, after one sperm fuses with the ovum, which layer changes to prevent polyspermy, and why does this ensure that only one sperm can fertilise the egg? Include the roles of the zona pellucida and cortical reaction. (A) Corona radiata (B) Zona pellucida (C) Acrosome (D) Zygote";
    const url = new URL(googleSearchUrl(question, "NCERT Class 12 Biology"));

    expect(url.origin).toBe("https://www.google.com");
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("q")).toBe(`NCERT Class 12 Biology ${question}`);
    expect(url.searchParams.get("q")?.length).toBeGreaterThan(180);
  });
});