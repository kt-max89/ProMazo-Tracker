---
name: Personal MCP boundary
description: Keep external task writes distinct from chat proposals and atomic with retry receipts.
---
External MCP writes are explicitly consented direct actions, not in-app chat proposals. Reuse domain validation and real member attribution; do not route MCP requests through a model or relax chat's proposal/approval boundary.

**Why:** External clients already manage conversations and confirmations. Server permission grants—not client confirmations—authorize mutations. A separate implementation of task rules would drift from the tracker.

**How to apply:** Keep a write, its task history, and its durable idempotency receipt in one database transaction. Publish live invalidations only after commit. Preserve this boundary when adding services or changing database access.

MCP activity does not mean a human is online.

**Why:** Assistants can run while their owner is away; fabricating a browser session would misrepresent presence and compromise session lifecycle rules.

**How to apply:** Aggregate separate expiring MCP leases with browser presence and label their origin. Do not expose private action text through presence.
