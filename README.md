# PhotoVault

Serverless photo-sharing app on AWS Amplify (Gen 2). Final project, Introduction to Cloud Computing, BCS-9A.

**Live app:** `https://main.<APP_ID>.amplifyapp.com` (fill in after first deploy)

## How each requirement is met

| #   | Requirement                                        | Where                                                                     |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Google sign-in through Cognito                     | `amplify/auth/resource.ts` (`externalProviders.google`)                   |
| 2   | Groups + Post Confirmation trigger                 | `groups: ['Admins','Users']`, `amplify/auth/post-confirmation/`           |
| 3a  | REST API (API Gateway + Lambda), Cognito protected | `amplify/backend.ts`, `amplify/functions/photo-api/`                      |
| 3b  | GraphQL API (AppSync), Cognito protected           | `amplify/data/resource.ts`                                                |
| 4   | S3 upload / view                                   | `amplify/storage/resource.ts`, `src/components/Upload.tsx`, `Gallery.tsx` |
| 5   | CI/CD via Amplify                                  | `amplify.yml` + Amplify console connected to GitHub `main`                |
| 6   | Pipeline checks                                    | `.github/workflows/ci.yml` (ESLint, Prettier, Gitleaks, CodeQL, Snyk)     |
| 7   | CloudWatch                                         | `amplify/backend.ts` (dashboard, alarm, SNS); JSON Lambda logs            |
| 8   | Deployment                                         | Amplify Hosting live URL                                                  |

Architecture: `docs/architecture.png`. Tool findings: `docs/FINDINGS.md`.

---

## Setup guide (do these in order)

Use one AWS region throughout (for example `us-east-1`).

### 1. Push to GitHub (5 min)

```bash
npm install
git init && git add . && git commit -m "Initial PhotoVault"
git branch -M main
git remote add origin https://github.com/<you>/photovault.git
git push -u origin main
```

Keep the repo **public** (CodeQL is free on public repos; instructor and TA can see it).

### 2. Google OAuth client (10 min)

1. Google Cloud Console → create project → **APIs & Services → OAuth consent screen**: External, app name PhotoVault, your email. Add yourself (and any test accounts) as **Test users**.
2. **Credentials → Create credentials → OAuth client ID → Web application**.
3. Leave redirect URIs empty for now. Copy the **Client ID** and **Client secret**.

### 3. Create the Amplify app (10 min + ~10 min build)

1. AWS Console → **Amplify → Create new app → GitHub** → authorize → pick the repo, branch `main`.
2. It detects `amplify.yml`. If asked for a service role, let it create one. Click **Save and deploy**.
3. The first build will **fail** because the Google secrets do not exist yet. That's expected.
4. In the app: **Hosting → Secrets → Manage secrets** (branch `main`), add:
   - `GOOGLE_CLIENT_ID` = your client ID
   - `GOOGLE_CLIENT_SECRET` = your client secret
5. Optional: **Hosting → Environment variables** → `ALARM_EMAIL` = your email (alarm notifications).
6. **Redeploy this version.** Wait for the build to succeed.

The callback URL `https://main.<APP_ID>.amplifyapp.com/` is added to Cognito automatically from the build environment.

### 4. Finish Google ↔ Cognito link (5 min)

1. AWS Console → **Cognito → User pools** → the `amplifyAuthUserPool…` pool → **Branding → Domain**. Copy the Cognito domain, e.g. `https://xxxxxxxx.auth.us-east-1.amazoncognito.com`.
2. Back in Google Cloud → your OAuth client:
   - **Authorized JavaScript origins:** the Cognito domain
   - **Authorized redirect URIs:** `<Cognito domain>/oauth2/idpresponse`
3. Save (can take a few minutes to apply).

### 5. Test the app

1. Open the live URL → **Sign in with Google**.
2. You should see a `Users` badge (added by the Post Confirmation trigger).
3. Upload a photo → it appears in the gallery.
4. **REST API** tab → `GET /health` and `GET /profile` return JSON.

### 6. Make yourself admin (2 min)

Cognito → user pool → **Groups → Admins → Add user** → your Google user. In the app press **Refresh**: you now have an `Admins` badge, can delete any photo, and can call `/admin/test-error`.

### 7. CI secrets (5 min)

1. Sign up at snyk.io with GitHub → **Account settings → Auth Token** → copy.
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**: `SNYK_TOKEN`.
3. GitHub repo → **Settings → Code security**: enable **Secret scanning** and **Push protection** (free on public repos).
4. **Actions** tab → re-run the CI workflow. All 4 jobs should be green.

### 8. Show monitoring working (10 min)

1. In the app as admin, click `GET /admin/test-error` 2–3 times (returns 502, which is intended).
2. CloudWatch → **Alarms**: `PhotoApiErrorAlarm` goes to **In alarm** within ~5 min (email arrives if `ALARM_EMAIL` was set and you confirmed the SNS subscription).
3. CloudWatch → **Dashboards** → the PhotoVault dashboard: invocations, errors, 4XX/5XX, AppSync and trigger graphs.
4. CloudWatch → **Log groups** → `/aws/lambda/…photo-api…` → the logged error. Also open the post-confirmation log group to show the "User added to default group" entry.

### Screenshots to take

- Amplify build history + a successful build (Provision / Build / Deploy steps)
- GitHub Actions run with all jobs green, plus each job's steps expanded
- `.github/workflows/ci.yml` visible in the repo
- App: signed in with Google, group badge, gallery, REST responses
- Cognito: groups page, user in `Users`, Google identity provider
- CloudWatch: dashboard, alarm in ALARM, log events

## Local development (optional)

```bash
npx ampx sandbox secret set GOOGLE_CLIENT_ID
npx ampx sandbox secret set GOOGLE_CLIENT_SECRET
npx ampx sandbox          # deploys a personal backend, writes amplify_outputs.json
npm run dev               # http://localhost:5173
```

Delete with `npx ampx sandbox delete` when done. Skip this if short on time; the hosted deploy is what gets graded.

## Scripts

`npm run lint` · `npm run format:check` · `npm run format` · `npm run build`
