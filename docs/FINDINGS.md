# CI tool findings

Results from the checks in `.github/workflows/ci.yml` and what was done about them.

## ESLint

- **Found:** 2 errors from `react-hooks/set-state-in-effect` in `src/useSession.ts` and `src/components/Gallery.tsx`. State was set synchronously inside `useEffect`, which can cause cascading re-renders.
- **Fixed:** data loading moved into plain async functions; effects only set state in the promise callback and ignore results after unmount (`cancelled` flag). Lint now passes with 0 problems.

## Prettier

- **Found:** template files used a different style (no semicolons, double quotes).
- **Fixed:** added `.prettierrc.json`, formatted the codebase once. `prettier --check` passes.

## Gitleaks / GitHub secret scanning

- **Result:** no secrets found. Google client ID/secret are stored as Amplify secrets (SSM Parameter Store), the Snyk token as a GitHub Actions secret. `amplify_outputs.json` and `.env*` are git-ignored.

## CodeQL (security-extended)

- **Result:** _fill in from the Security → Code scanning tab after the first run._ Expected: no high-severity alerts. Uploads are restricted to images ≤ 5 MB, file names are sanitized before building the S3 key, and React escapes all rendered text.

## Snyk / npm audit

- **Production dependencies** (what ships to the browser: `react`, `aws-amplify`, `@aws-amplify/ui-react`): **0 vulnerabilities**. The strict Snyk step passes.
- **Dev tooling** (Amplify CLI/codegen, used only at build time):
  - 4 critical in `handlebars` ≤ 4.7.9 (JavaScript injection). **Fixed** with an npm `overrides` entry pinning `handlebars@^4.7.10`.
  - High in `lodash` ≤ 4.17.23. **Fixed** with an override to `lodash@^4.18.1`.
  - Remaining high/moderate in `immutable`, `zod`, `@graphql-tools/utils`, `glob`, `minimatch`: **documented, accepted risk**. They are transitive dependencies of `@aws-amplify/backend-cli` code generators, run only inside the CI/Amplify build container, process only our own schema, and are never bundled into the app. The fixes need major-version upgrades that Amplify's generators do not support yet; to be revisited when AWS updates the CLI. The dev scan runs as a report-only step so these stay visible.
