# Common Cycles: contributor and agent guide

This is a public repository. Write every file, commit message and pull request for outside readers.

## Rules

- **Public material only.** No private data, credentials, internal hostnames, customer or organisation examples, or personal details. Use `example.com` for any placeholder address.
- **Official sources only.** Every holiday or makeup workday must come from an official public source cited in that overlay's `sources`. Set `coverage` to exactly the range the source settles. Mark an overlay `partial` if its source leaves any day in coverage unsettled. Never add a date the source does not state.
- **The calendar rule is fixed.** Cycle files are derived from `lib/rule.mjs`. Never move a cycle or free week to fit a holiday.
- **The contract is stable.** Consumers read `cycles/*.yaml` and `holidays/*/*.yaml` directly. Adding a file is fine. Renaming or removing a key, or changing a meaning, needs a new contract version.
- **No dependencies.** The tooling uses only the Node.js standard library.

## Workflow

- Work on a branch, and open a pull request. Nothing is pushed directly to `main`.
- Commits must be signed. Pull requests merge by squash.
- Run `npm test` before you push. It runs the unit tests, the 2027-C1 benchmark and `validate`, and checks that `dist/` is up to date.
- After changing a cycle file or overlay, run `node bin/common-cycles.mjs build-dist` and commit the regenerated `dist/` files.
- GitHub Actions must be pinned to a full commit SHA, with the version in a trailing comment.
