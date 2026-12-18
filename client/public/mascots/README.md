# Team mascot renderer

The two assets in this directory come from the Mission Loop repository
(`wr-max52/mission-loop`, `assets/researchers.js` and `assets/backs.json`).
They are copied without changing the original renderer to preserve the existing
pixel art and animation. Only the small validated configuration in
`shared/mascots.ts` is persisted; the tracker does not import the entire Avatar Studio.

Run the existing team workspace migration before deploying the change
(`npm run db:team-workspaces`, already in `scripts/post-merge.sh`).
Task completion celebrations are local to the browser that successfully updates
a task to Done. A project team takes priority over the user's own team(s);
unassigned tasks use the user's team(s), or the starter mascot. Reduced motion
disables the dance and confetti.
