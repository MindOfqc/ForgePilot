# Contributing to ForgePilot

ForgePilot is provided under the custom Personal Learning Use License in `LICENSE.md`; it is not an open-source license. Do not submit code, documentation, or assets unless you have prior written permission from the maintainer and have agreed on the terms that apply to your contribution. The guidance below applies only to maintainer-approved contributions.

ForgePilot's implementation follows the topic order of the project study material, with technical details checked against the reference implementation. The study material groups topics; it is not a step-by-step coding tutorial.

The commit timeline reflects the maintainer's recorded development period. Some related changes were committed later in batches. For future work, keep commit messages scoped to reviewable changes and use dates supported by the actual development record.

## Branches and commits

- `main` contains released, stable versions. Merge release-ready changes from `develop` into `main`.
- `develop` is the integration branch. Start new work from the latest `develop` and merge completed work back into it.
- Create one short-lived `feature/<topic>` branch per feature, such as `feature/readme-screenshot`; merge it into `develop` when complete, then remove the finished feature branch.
- Use Conventional Commit titles such as `feat:`, `fix:`, `docs:`, `test:`, and `chore:`.
- Keep each commit to one reviewable implementation point. Include the relevant study topic or source area in the commit body when useful.

## Verification and claims

- Record the commands actually run and their results. Mark checks that were not run as such.
- Separate implemented behavior from plans, local demos, and deployment claims.
- Do not claim production throughput, multi-tenant isolation, or process sandboxing without evidence.

## Local data

Do not commit `.env`, API credentials, local databases, uploads, generated indexes, build output, or other `.data/` runtime state. Add new configuration keys to `.env.example` with placeholders or local-development values only.

Product labels use ForgePilot. Stable `devflow_*` MCP tool names and `.devflow` repository configuration paths remain as compatibility identifiers from the reference implementation.
