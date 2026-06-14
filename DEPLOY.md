# Push to GitHub & deploy to Vercel

The repo is initialized and committed locally as `amine-rabi <isanoxel@gmail.com>`
on branch `main`. Secrets (`.env`, `app/.env.local`) are gitignored and NOT tracked.

## 1. Create the GitHub repo and push

GitHub CLI isn't installed, so create the empty repo in the browser first:

1. Go to https://github.com/new (signed in as **amine-rabi**)
2. Name it `arbiter`, leave it empty (no README/gitignore/license)
3. Then run, from the project root:

```bash
git remote add origin https://github.com/amine-rabi/arbiter.git
git push -u origin main
```

If prompted to authenticate, use your GitHub username + a Personal Access Token
(Settings → Developer settings → Tokens) as the password.

## 2. Deploy to Vercel

The Next.js app lives in the `app/` subdirectory, so the Vercel project root
must be set to `app`.

### Option A — Vercel dashboard (easiest)
1. https://vercel.com/new → Import the `arbiter` GitHub repo
2. **Root Directory**: set to `app`
3. Framework preset: **Next.js** (auto-detected)
4. Add Environment Variables:
   - `NEXT_PUBLIC_GENLAYER_NETWORK` = `studionet`
   - `NEXT_PUBLIC_ESCROW_ADDRESS` = `0x609f5b61Fe8e8CF7f3c0f730d4977CF1949Ae86d`
5. Deploy.

### Option B — Vercel CLI (already installed)
From the project root:

```bash
cd app
vercel login          # authenticate in the browser
vercel link           # create/link the project
vercel env add NEXT_PUBLIC_GENLAYER_NETWORK production   # enter: studionet
vercel env add NEXT_PUBLIC_ESCROW_ADDRESS production     # enter the 0x address
vercel --prod         # deploy
```

## Important notes
- NEVER add `DEPLOYER_PRIVATE_KEY` to Vercel — it's only for the local deploy
  script. The frontend only needs the two `NEXT_PUBLIC_` values above.
- The escrow contract is already deployed on studionet at
  `0x609f5b61Fe8e8CF7f3c0f730d4977CF1949Ae86d`. Redeploying the frontend does
  not redeploy the contract.
