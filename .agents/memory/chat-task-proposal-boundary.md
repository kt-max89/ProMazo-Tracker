---
name: Chat task-proposal boundary
description: Protected behavior when improving the chat assistant's read and answer capabilities.
---

Treat task proposals as a protected subsystem when changing chat routing, retrieval, prompts, or read-only team support. Preserve the proposal JSON contract, validation and defaults, proposal event ordering, explicit approval step, and proposal review UI.

Preserve retrieved task identity as server-owned structured conversation metadata, never reconstruct it from model prose or document mentions. Bounded lists must omit whole ID/title pairs and declare partial results.

**Why:** Read answers may omit IDs, duplicate titles are valid, and historical prose is not proof of a database identity. A singleton remaining after truncation does not prove uniqueness.

**How to apply:** Use saved references only for identity; refresh the full task before edits and require explicit approval. Do not backfill old conversations with guessed IDs or let earlier proposed changes become current edit instructions.

Assignment review is an intentional exception: chat creation approvals may assign multiple active members sharing any of the reviewer's teams, and explicit reviewed selections (including no selections) take precedence over model name suggestions. This restriction is specific to creation approval, not ordinary chat edits, general task access, or historical assignments.

**Why:** The user requested team-only multi-person chat assignment while explicitly excluding changes to other assignment controls, project/task visibility, and the model's single-name proposal format.

**How to apply:** Keep team eligibility confined to chat review/approval. Never reinstate the approver fallback after an explicit empty selection, or change model prompts to require multi-person IDs.

**Why:** The user explicitly identified task creation as the chat capability that already works well and asked that general assistant improvements not destabilize it.

**How to apply:** Separate read-tool orchestration changes from task-proposal behavior. If proposal context needs performance work, verify proposal accuracy and approval behavior independently before changing it.

Use isolated system prompts for existing-task edits rather than appending edit rules to the creation prompt.

**Why:** In live checks, the creation JSON example and best-effort drafting instructions caused the model to emit creation proposals for explicit edit requests despite an edit-rules addendum. Isolation prevents both format confusion and creation-default leakage.

**How to apply:** Keep edit clarification and partial-field semantics separate from creation drafting; never silently accept a creation proposal as an edit or create a replacement for an unresolved edit.

Follow-up edit history resolves task identity, not an accumulation of pending changes. Each new review concerns the latest requested fields only.

**Why:** Live model checks carried status/size changes from an earlier unapproved proposal into an "also clear its date" follow-up. That could reintroduce dismissed changes or overwrite fields the latest request did not address.

**How to apply:** Use history for identity only, then isolate latest-turn field/reference extraction as well as generation; reject out-of-turn fields. Review adjustments remain free before approval.

Validate generated reference identity against the resolved request, not merely existence or eligibility. This restriction ends at the editable review, where deliberate user adjustments are allowed.

**Why:** A valid-but-different project or person can pass ordinary mutation validation while still contradicting the chat request. Generation validation and reviewed approval have different responsibilities.

**How to apply:** Treat resolved names/IDs and requested assignee add/remove/replace semantics as the generation boundary; keep normal reference eligibility and consistency checks at approval.

Starting a new conversation discards the old conversation's unsent draft and unapproved reviews, not its saved history. It must not save an empty conversation merely because the user clicked New Chat.

**Why:** The approved navigation repair requires a genuinely fresh conversation. Late replies or history reads can otherwise restore a dismissed review after the visible chat has already been reset.

**How to apply:** Preserve this conversation boundary when changing asynchronous chat loading or navigation. An old conversation's pending result must never become a new conversation's task review.

Treat adoption of a newly created conversation ID as continuation of the first turn, not a history-navigation event.

**Why:** Reloading history when the first submitted message gains its saved ID can abort that same turn or erase its optimistic message. Real navigation must still discard transient state.

**How to apply:** Keep first-turn URL adoption distinct from activation of saved history, and guard approval completions by conversation lifetime rather than individual model-request lifetime.

Use native structured output for the chat answer/proposal envelope; prompt-only JSON instructions are not a reliable provider contract.

**Why:** Live Sonnet checks returned prose and fenced JSON despite explicit JSON-only instructions. Accepting snippets from that prose would weaken validation; rejecting it made otherwise useful creation drafts disappear.

**How to apply:** Keep provider-level output constraints alongside application validation. Invalid or truncated final output must still yield no proposal, never permissively extract a draft. Verify provider schema acceptance with a live request as well as local tests: a locally valid nullable-enum schema was rejected by the provider when integrating a newer edit-model adapter.

Give an edit-only gate an explicit read/create choice, rather than exposing only edit preparation and relying on the model to choose no tool.

**Why:** Live checks repeatedly classified “draft a new task … assign it” as an edit to previously discussed work, even after prompt examples clarified the distinction.

**How to apply:** Distinguish new-draft assignment details from edits to existing tasks before applying protected target/field extraction; verify both creation follow-ups and existing-edit follow-ups.