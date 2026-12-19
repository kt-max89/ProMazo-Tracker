import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { Clock, AlertCircle, Flag, CheckCircle2 } from "lucide-react";
import { STATUSES, statusMeta } from "../client/src/lib/task-status-meta";
import { taskStatuses } from "../shared/schema";

test("shared board metadata preserves status values, ordering, labels and icons", () => {
  assert.deepEqual(STATUSES.map(status => status.value), [...taskStatuses]);
  assert.deepEqual(STATUSES.map(status => status.label), ["Not started", "In progress", "Needs review", "Done"]);
  assert.deepEqual(STATUSES.map(status => status.icon), [Clock, AlertCircle, Flag, CheckCircle2]);
  for (const status of STATUSES) assert.equal(statusMeta(status.value), status);
  assert.equal(statusMeta("unknown"), STATUSES[0]);
});

test("all status surfaces use gray, blue, purple and green with explicit theme variants", () => {
  // Badges use Tailwind's violet and emerald shades for review and done; headers use purple and green.
  const badgeFamilies = ["slate", "blue", "violet", "emerald"];
  const headerFamilies = ["slate", "blue", "purple", "green"];
  STATUSES.forEach((status, index) => {
    const badge = badgeFamilies[index];
    const classes = status.badgeColor.split(" ");
    for (const prefix of ["border-", "bg-", "text-", "dark:border-", "dark:bg-", "dark:text-"]) {
      assert.ok(classes.some(c => c.startsWith(`${prefix}${badge}-`)),
        `${status.value} badge has ${prefix}${badge}-*`);
    }
    assert.ok(classes.every(c => c.includes(`-${badge}-`) || c.startsWith(`${badge}-`)),
      `${status.value} badge uses only ${badge}`);
    const header = headerFamilies[index];
    assert.equal(status.headerColor, index === 0
      ? "text-slate-600 dark:text-slate-400"
      : `text-${header}-700 dark:text-${header}-400`);
    // Columns share the neutral card surface; the status colour comes from badges and headers.
    assert.equal(status.columnBg, "bg-card/85 dark:bg-card/90");
    assert.equal(status.columnBorder, "border-border");
  });
});

test("both boards use shared metadata rather than a local status palette", () => {
  for (const page of ["tasks-page", "my-tasks-page"]) {
    const source = readFileSync(new URL(`../client/src/pages/${page}.tsx`, import.meta.url), "utf8");
    assert.match(source, /import \{[^}]*STATUSES[^}]*\} from "@\/lib\/task-status-meta"/);
    assert.doesNotMatch(source, /const STATUSES\s*=/);
    for (const property of ["columnBg", "columnBorder", "headerColor"]) {
      assert.ok(source.includes(`status.${property}`), `${page} uses shared ${property}`);
    }
  }
  const mainBoard = readFileSync(new URL("../client/src/pages/tasks-page.tsx", import.meta.url), "utf8");
  assert.match(mainBoard, /statusMeta\(task.status\)/);
  assert.match(mainBoard, /meta.badgeColor/);
});
