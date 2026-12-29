# Putting the game server online

The website and the game server are hosted separately. This sets up the game server on AWS from the browser, with nothing to install: one container on Fargate, a load balancer for HTTPS, and a PostgreSQL database with daily backups.

You need an AWS account, a domain name whose DNS you can edit, and this repository on GitHub. Pick an AWS region near most of your players (top right of the AWS console) and stay in it for every step.

**It costs money from the moment step 2 finishes**, whether or not anyone is playing: expect about $60 to $70 a month (the container, the load balancer, the database and their public addresses). Check with the [AWS calculator](https://calculator.aws) for your region, and set an alert under Billing → Budgets first.

The steps use `game.example.com` for the game server's address and `https://example.com` for the website's. Use your own.

## 1. A certificate

1. AWS console → **Certificate Manager** → **Request** → public certificate, for `game.example.com`, with **DNS validation**.
2. Open the certificate. It shows a CNAME name and value: add that record where your domain's DNS is managed.
3. Wait until its status is **Issued** (usually minutes), then copy its **ARN**.

## 2. The stack

1. AWS console → **CloudFormation** → **Create stack** → with new resources → **Upload a template file** → `infra/game-server.yml`.
2. Name it `roma`, and fill in:
   - **CertificateArn**: from step 1.
   - **SiteOrigins**: every address the website opens on, starting with `https://` and with no slash at the end, separated by commas: `https://example.com,https://www.example.com`.
   - **ServerCount**: leave **0**. There is no server to run yet.
   - **CreateGitHubProvider**: `yes`, unless IAM → Identity providers already lists `token.actions.githubusercontent.com`.
   - **BackupDays**: leave **1** on AWS's free plan, which refuses a week of backups. On a paid plan, use **7**.
3. Tick the box that lets it create IAM resources, and submit. The database takes most of the 10 to 15 minutes.
4. Open the stack's **Outputs** tab: the next steps use the three values there.

If it fails and the stack says `ROLLBACK_COMPLETE`, it can't be updated: delete it, then create it again.

## 3. The address

Where your domain's DNS is managed, add a CNAME record: `game` → the **BalancerAddress** output. On Cloudflare, set it to **DNS only** (grey cloud): behind the proxy the server would see Cloudflare's address in place of each player's, and its limit on password guesses would count everyone as one.

## 4. The server

1. Push this code to `main` on GitHub.
2. GitHub → the repository → **Settings** → **Secrets and variables** → **Actions** → **Variables** tab. Add `AWS_ROLE_ARN` (the **DeployRoleArn** output) and `AWS_REGION` (the **Region** output). Neither is a password.
3. GitHub → **Actions** → **Game server** → **Run workflow**. It builds the server and stores it in AWS.

   If it fails with `Not authorized to perform sts:AssumeRoleWithWebIdentity`, open its step **Show the stack's GitHubRepo value**, copy the value it prints, put it in the stack's **GitHubRepo** (CloudFormation → **Update** → use the existing template), and run the workflow again. Repositories created, renamed or moved after 15 July 2026 have ID numbers in it.
4. CloudFormation → the `roma` stack → **Update** → use the existing template → set **ServerCount** to **1** → submit. This starts it.
5. Open `https://game.example.com/health`. It should say `ok`.

## 5. The website

Where the website is hosted, set the environment variable below, then redeploy: it is built into the site.

```
NEXT_PUBLIC_GAME_SERVER=https://game.example.com
```

**Live in Rome** now appears on the front page.

## Afterwards

- **A new version of the server**: push to `main`, then Actions → Game server → Run workflow. The old one saves everyone and stops before the new one starts, so players are cut off for a minute or so and reconnect by themselves. When the messages between site and server change, deploy both.
- **What it is doing**: CloudWatch → Log groups → `/roma/game`.
- **If it won't start**: the last lines of that log say why. A deployment that keeps failing is stopped and the previous one put back.
- **If the site can't connect** but `/health` says `ok`: the website's exact address is missing from **SiteOrigins**. Update the stack.
- **Turning it off**: update the stack with **ServerCount** 0 to stop the container; the load balancer and database still cost. To remove everything, turn off **Deletion protection** on the database (RDS → Modify), then delete the stack. A last snapshot of the database is kept, and costs a little until you delete it.

## One server, for now

Lives and who is in the city are kept in the server's memory, and written to the database every ten seconds and after each thing a player does. That is why **ServerCount** stops at 1. It holds several instances of the city, of 100 players each, and should manage a few hundred at once as set up here (600 took a quarter of one laptop core in a test; AWS itself is untested); raise `Cpu` and `Memory` in the template first when it gets busy. Running several servers would need Redis, and a rule that each life belongs to one of them.
