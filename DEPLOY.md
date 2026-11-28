# Putting Priorities online

You'll set up three free accounts: **Neon** (the database), **Vercel** (runs the app) and **Google Cloud** (the "Sign in with Google" button). Do them in this order. It takes about 20 minutes.

You never need to run a command. Some steps ask you to copy a value. Paste those only into the places named here, never into a chat, because they work like passwords.

Keep a scratch note open (for example in Notes). You'll collect four values in it:

| Value | Where it comes from |
|---|---|
| Database connection string | Part 1 (Neon) |
| App web address | Part 2 (Vercel) |
| Google Client ID | Part 3 (Google) |
| Google Client secret | Part 3 (Google) |

---

## Part 1: Neon database (5 min)

1. Open **https://console.neon.tech/signup** and choose **Continue with Google** or **Continue with GitHub**.
2. If Neon asks you to create a project:
   - **Project name:** `priorities`
   - **Postgres version:** leave the default
   - **Region:** **AWS US East 1 (N. Virginia)**. This is closest to Vercel's default servers.
   - Click **Create project**.
3. On the project dashboard, click the **Connect** button near the top right.
4. In the box that opens:
   - Leave **Branch** as `main` and **Database** as `neondb`.
   - Turn **Connection pooling** **off**.
   - Click **Copy snippet** (or the copy icon next to the line starting with `postgresql://`).
5. Paste it into your scratch note as **Database connection string**. It looks like
   `postgresql://neondb_owner:xxxx@ep-something.us-east-1.aws.neon.tech/neondb?sslmode=require`.
   If the snippet has extra text around it (like `DATABASE_URL=` or quotes), keep only the part from `postgresql://` to the end.

---

## Part 2: Vercel, first deploy (5 min)

1. Open **https://vercel.com/signup**. Choose **Hobby**, type your name, then **Continue with GitHub** and approve.
2. Open **https://vercel.com/new**.
3. Under **Import Git Repository** you should see **becoming**. Click **Import** next to it.
   - If it isn't listed, click **Adjust GitHub App Permissions →**. Under **Repository access**, choose **Only select repositories**, add **becoming**, click **Save**, then return to https://vercel.com/new.
4. On the **Configure Project** screen:
   - **Framework Preset:** Next.js (it should already say this)
   - Leave Root Directory and the build settings alone.
   - Click **Environment Variables** to open it. Add these four, one at a time. Type the **Key**, paste or type the **Value**, then click **Add**.

     | Key | Value |
     |---|---|
     | `DATABASE_URL` | your **Database connection string** from Part 1 |
     | `AUTH_SECRET` | open **https://generate-secret.vercel.app/32** in a new tab and copy the random text it shows |
     | `ALLOWED_EMAIL` | the Google address you'll sign in with (your personal Gmail) |
     | `APP_TIMEZONE` | `America/New_York` |

5. Click **Deploy**. Wait about 2 minutes for the confetti screen. The build also creates the database tables and fills in your areas, goals and routines.
6. Click **Continue to Dashboard**. Under **Domains** you'll see an address like `becoming-abc123.vercel.app` (or `becoming.vercel.app`). Copy it into your scratch note as **App web address**, *without* the `https://`.

   If you open it now, you'll see the sign-in page, but the button won't work until Part 3 is done.

---

## Part 3: Google sign-in (8 min)

**3a. Create a Google Cloud project**

1. Open **https://console.cloud.google.com/projectcreate**. Sign in with your personal Gmail if asked, and accept the terms if this is your first time.
2. **Project name:** `Priorities`. Leave **Location** as is. Click **Create**.
3. Wait a few seconds. Make sure the project picker at the top left of the page says **Priorities**. If it doesn't, click it and choose **Priorities**.

**3b. Set up the sign-in screen**

4. Open **https://console.cloud.google.com/auth/overview** and click **Get started**.
5. Fill in the four steps:
   - **App Information:** App name `Priorities`; User support email = your Gmail. Click **Next**.
   - **Audience:** choose **External**. Click **Next**.
   - **Contact Information:** your Gmail. Click **Next**.
   - **Finish:** tick the agreement box, click **Continue**, then **Create**.
6. Open **https://console.cloud.google.com/auth/audience**. Under **Test users**, click **+ Add users**, enter your Gmail and click **Save**.
   (The app stays in "Testing" mode. That's right for a private app: only the test users you list can sign in.)

**3c. Create the login keys**

7. Open **https://console.cloud.google.com/auth/clients** and click **+ Create client**.
8. **Application type:** **Web application**. **Name:** `Priorities web`.
9. Under **Authorized redirect URIs**, click **+ Add URI** and paste the line below, with your App web address from Part 2 in place of `YOUR-ADDRESS`:

   ```
   https://YOUR-ADDRESS/api/auth/callback/google
   ```

   Example: `https://becoming-abc123.vercel.app/api/auth/callback/google`

   Leave **Authorized JavaScript origins** empty.
10. Click **Create**. A box shows **Client ID** and **Client secret**. Copy both into your scratch note *now* (use the copy icons), because the secret is only fully shown once. Then click **OK**.

---

## Part 4: Connect Google to Vercel (3 min)

1. Open **https://vercel.com/dashboard**, click the **becoming** project, then **Settings** in the top menu, then **Environment Variables** on the left.
2. Add two more variables, the same way as before:

   | Key | Value |
   |---|---|
   | `AUTH_GOOGLE_ID` | your **Client ID** |
   | `AUTH_GOOGLE_SECRET` | your **Client secret** |

   Click **Save**.
3. Click **Deployments** in the top menu. On the top (newest) row, click the **⋯** button on the right, then **Redeploy**, then **Redeploy** again to confirm. Wait about 2 minutes.

---

## Part 5: Sign in

1. Open `https://YOUR-ADDRESS` (your App web address).
2. Click **Continue with Google** and pick your Gmail.
3. Google may show **"Google hasn't verified this app"**. That's expected for a private app in Testing mode. Click **Continue**.
4. You land on **Today**. Done.

You can now delete the scratch note. The values are saved in Vercel and Google.

---

## If something goes wrong

- **"Error 400: redirect_uri_mismatch"** from Google: the address in Part 3 step 9 doesn't exactly match your Vercel address. Check for a typo, `https://`, and no trailing slash. Fix it at https://console.cloud.google.com/auth/clients → **Priorities web**, then save. It can take a few minutes to take effect.
- **Back on the sign-in page with "That account isn't allowed here"**: `ALLOWED_EMAIL` in Vercel doesn't match the Google account you picked. Fix it under Settings → Environment Variables, then redeploy (Part 4 step 3).
- **"Access blocked … has not completed the Google verification process"**: your Gmail isn't listed as a test user (Part 3 step 6).
- **Vercel build fails with `P1001` or `Can't reach database`**: `DATABASE_URL` is wrong or incomplete. Copy it from Neon again (Part 1 step 3), update it in Vercel and redeploy.

Every push to the `main` branch on GitHub redeploys the app automatically.
