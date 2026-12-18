# Team mascot renderer

The two assets in this directory come from the Mission Loop repository
(`wr-max52/mission-loop`, `assets/researchers.js` and `assets/backs.json`).
They are copied without changing the original renderer to preserve the existing
pixel art and animation. Only the small validated configuration in
`shared/mascots.ts` is persisted; the tracker does not import the entire Avatar Studio.

Run the existing team workspace migration before deploying the change
(`npm run db:team-workspaces`, already in `scripts/post-merge.sh`).
Task completion celebrations are local to the browser that successfully updates
a task to Done. Every team’s real mascot joins each successful completion dance, with the
completing project’s team(s) first. When no team exists yet, a starter mascot
celebrates instead. Unassigned tasks prioritize the completing user's teams. Reduced motion
disables the dance and confetti.
