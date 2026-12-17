import React from "react";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown, normalizeMarkdownTables } from "../client/src/components/markdown";

const example = "✅ What's In Progress Right Now\n| Task | Assignees | |---|---| | Revise GNC Macro (Phase 2) | Eesha, Sarah, Viya | | Develop BU Reports for GNC Adoption | Eesha, Sarah, Viya | | New Account Segmentation Ideation & Brainstorming | Bhavya, Eesha, Sarah | | Gap Analysis - OSAS (due 11/17) | Thrisha | | Finalize Presentation Slides & Script for Ana Readout | Sarah, Eesha |";
const render = (text: string) => renderToStaticMarkup(<Markdown>{text}</Markdown>);

test("assistant table sizing is opt-in and preserves seven columns and short references", () => {
  const text = "| # | Title | Status | Project | Milestone | Due Date | Size |\n|---|---|---|---|---|---|---|\n| [#39](/tasks/39) | Make the app generally more awesome | Not Started | Alpha Project | Test | 2026-10-03 | S |";
  const html = renderToStaticMarkup(<Markdown variant="assistant">{text}</Markdown>);
  assert.equal((html.match(/<th /g) || []).length, 7);
  assert.equal((html.match(/<td /g) || []).length, 7);
  assert.match(html, /overflow-wrap:normal/);
  assert.match(html, /whitespace-nowrap/);
  assert.match(html, /href="\/tasks\/39"/);
  assert.doesNotMatch(render(text), /overflow-wrap:normal|whitespace-nowrap/);
});

test("renders the user's collapsed table as five rows and two headers", () => {
  const html = render(example);
  assert.equal((html.match(/<th /g) || []).length, 2);
  assert.equal((html.match(/<td /g) || []).length, 10);
  assert.match(html, /<table/);
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /Gap Analysis - OSAS/);
});

test("supports normal tables, headings, lists, emphasis, links, checkboxes and line breaks", () => {
  const html = render("# Heading\n\n**Bold** and *italic* and ~~removed~~\nnext line\n\n- [x] Done\n- [ ] Pending\n\n[Link](https://example.com)\n\n| A | B |\n|---|---|\n| 1 | 2 |");
  for (const tag of ["h1", "strong", "em", "del", "ul", "a", "table", "br"]) assert.match(html, new RegExp(`<${tag}[ >/]`));
  assert.match(html, /type="checkbox"/);
  assert.match(html, /disabled/);
});

test("does not rewrite literal pipes or fenced code", () => {
  for (const text of ["plain | text | with pipes", "`| A | B | |---|---| | x | y |`", "```\n| A | B | |---|---| | x | y |\n```"]) {
    assert.equal(normalizeMarkdownTables(text), text);
  }
});

test("blocks raw HTML and unsafe link URLs", () => {
  const html = render('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert%281%29)\n\n**Safe**');
  assert.doesNotMatch(html, /<script|onerror|javascript:/);
  assert.match(html, /<strong>Safe<\/strong>/);
});
