# Step-by-Step Guide: GitHub Repository & CI/CD Pipeline for Project Two

> **Tip:** This guide is written in Markdown. For a more readable experience, open it in preview mode. In VS Code, open `GUIDE.md` and press `Ctrl+Shift+V` (Windows/Linux) or `Cmd+Shift+V` (Mac) to open the preview. You can also click the preview icon (the split-pane icon with a magnifying glass) in the top-right corner of the editor. To see the source and preview side by side, press `Ctrl+K V` (Windows/Linux) or `Cmd+K V` (Mac).

This guide walks you through setting up your GitHub repository and creating the CI/CD pipeline (rubric criterion 5b). For the other coding tasks — writing the test suite (rubric criterion 2a) and implementing security monitoring (rubric criterion 3a) — see the TODO comments in the source files and the README for details.

## Part 1: Setting Up Your GitHub Repository

> **If you completed the Module Seven Activity:** You already have SSH access configured and are familiar with creating a GitHub repository. You still need to create a **new** repository for this project (Step 1) and push your code to it (Steps 3–4), but you can skip the SSH setup in Step 2.

Before you can use GitHub Actions, your code needs to live in a GitHub repository.

**Step 1: Create a new repository on GitHub.**

Go to github.com and sign in to your account.

Click the "+" icon in the top right corner and select "New repository."

Give your repository a name that reflects the project.

Ensure the repository is set to private.

Do not initialize the repository with a README, .gitignore, or license since your project already has files.

Click "Create repository." On the next page, note the SSH URL — it looks like `git@github.com:your-username/your-repo-name.git`. You will need this in Step 3.

**Step 2: Set up SSH access to GitHub.**

GitHub requires SSH keys for pushing code from the command line. If you completed the Module Seven Activity, you already have SSH access configured and can skip this step.

Generate a new SSH key (press Enter to accept the defaults when prompted):

```
ssh-keygen -t ed25519 -C "your-email@example.com"
```

Start the SSH agent and add your key:

```
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
```

Copy your public key to your clipboard:

```
cat ~/.ssh/id_ed25519.pub
```

Add the key to GitHub:

1. Go to GitHub > Settings (click your profile picture, then "Settings").
2. In the left sidebar, click "SSH and GPG keys."
3. Click "New SSH key."
4. Give it a title (e.g., "Codio"), paste your public key, and click "Add SSH key."

Verify the connection:

```
ssh -T git@github.com
```

You should see a message like "Hi your-username! You've successfully authenticated."

**Step 3: Connect your local project to the GitHub repository.**

Open a terminal in your Codio environment.

Navigate to the root of your project directory.

> **Tip:** Make sure your terminal is in the project root directory. Run `pwd` to confirm, and `ls` to verify you see the `backend/`, `frontend/`, and `e2e/` directories.

Your project includes a `.gitignore` file. This tells git which files and directories to leave out of version control — things like `node_modules/` (installed dependencies), `*.db` (database files), and `dist/` (build output). These files are generated locally and should not be committed to your repository. You don't need to modify this file.

Run the following commands, replacing the URL with your own repository's SSH URL from Step 1:

```
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin git@github.com:your-username/your-repo-name.git
git push -u origin main
```

**Step 4: Verify the push was successful.**

Go to your repository on GitHub and confirm that your project files are visible.

**Verify:** Run these commands to confirm everything is set up correctly:

```
git status              # Should show "On branch main" and "nothing to commit"
git remote -v           # Should show your GitHub URL for both fetch and push
git log --oneline -1    # Should show your "Initial commit"
```

## Part 2: Creating the CI/CD Pipeline

*This section supports rubric criterion 5b: A CI/CD pipeline that includes automated functional tests.*

GitHub Actions uses workflow files written in YAML to define your pipeline. Your project already includes an empty workflow file at `.github/workflows/ci.yml`.

**Step 1: Add the pipeline configuration.**

Open `.github/workflows/ci.yml` in your editor and paste the complete workflow file below. Read through the comments carefully before making any changes. Each comment explains what that section does and which rubric criterion it connects to.

```yaml
# ============================================================
# CI Pipeline Workflow — Project Two
# ============================================================
# This file defines your entire CI/CD pipeline. GitHub Actions
# reads this file and runs the stages you define every time
# the trigger conditions are met.
#
# This project has three separate packages, each with
# its own package.json:
#   backend/    — Express API server with unit tests
#   frontend/   — React SPA built with Vite
#   e2e/        — Playwright end-to-end test suite
#
# Each stage below targets the correct directory using
# "working-directory" so that npm commands run in the right
# package.
#
# YAML relies on consistent indentation to define structure.
# Use exactly 2 spaces per indent level. Do not use tabs.
# ============================================================

# ------------------------------------------------------------
# TRIGGER CONFIGURATION
# ------------------------------------------------------------
# The "on" section tells GitHub Actions when to run this
# pipeline. This configuration triggers the pipeline whenever
# code is pushed to main or a pull request is opened or
# updated against the main branch.
# ------------------------------------------------------------
name: CI

on:
  push:
    branches:
      - main
  pull_request:
    branches:
      - main

# ------------------------------------------------------------
# JOBS
# ------------------------------------------------------------
# A job is a set of steps that run on the same machine. The
# "test" job below runs on a fresh Ubuntu virtual machine
# hosted by GitHub. All steps within a job share the same
# filesystem and run in sequence. If any step fails, the
# remaining steps are skipped and the job is marked as failed.
# ------------------------------------------------------------
jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      # ------------------------------------------------------
      # SETUP STEPS
      # ------------------------------------------------------
      # These steps prepare the environment before any checks
      # run. "Checkout code" pulls your repository files onto
      # the runner. "Set up Node.js" installs the correct
      # version of Node so your application can run.
      # ------------------------------------------------------
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '24'

      # ------------------------------------------------------
      # STAGE 1: BACKEND TESTS
      # (Rubric criterion 2a and 5b)
      # ------------------------------------------------------
      # Installs backend dependencies and runs the unit test
      # suite. This catches functional regressions such as
      # broken service logic or incorrect validation before
      # any other stages run.
      # ------------------------------------------------------
      - name: Install backend dependencies
        run: npm install
        working-directory: backend

      - name: Run backend tests
        run: npm test
        working-directory: backend

      # ------------------------------------------------------
      # STAGE 2: FRONTEND BUILD
      # (Rubric criterion 5b)
      # ------------------------------------------------------
      # Installs frontend dependencies and runs the TypeScript
      # compiler and Vite bundler. This catches type errors,
      # import mistakes, and build failures that would prevent
      # the application from being deployed.
      # ------------------------------------------------------
      - name: Install frontend dependencies
        run: npm install
        working-directory: frontend

      - name: Build frontend
        run: npm run build
        working-directory: frontend

      # ------------------------------------------------------
      # STAGE 3: END-TO-END TESTS
      # (Rubric criterion 2a and 5b)
      # ------------------------------------------------------
      # Installs the e2e test dependencies and the Chromium
      # browser, then runs the full Playwright test suite.
      # These tests start the backend and frontend servers
      # automatically and verify the entire application works
      # together — API integration, user workflows, and
      # performance requirements.
      # ------------------------------------------------------
      - name: Install e2e dependencies
        run: npm install
        working-directory: e2e

      - name: Install Playwright browsers
        run: npx playwright install --with-deps chromium
        working-directory: e2e

      - name: Run e2e tests
        run: npx playwright test
        working-directory: e2e

      # ------------------------------------------------------
      # ARTIFACT UPLOAD
      # ------------------------------------------------------
      # Uploads the Playwright test report only when the
      # pipeline fails, which helps with debugging test
      # failures.
      # ------------------------------------------------------
      - name: Upload Playwright report
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: e2e/playwright-report/
          retention-days: 7
```

**Step 2: Commit and push the workflow file.**

```
git add .github/workflows/ci.yml
git commit -m "Add CI pipeline workflow"
git push origin main
```

**Verify:** Run this command to confirm your commit:

```
git log --oneline -3    # Should show "Add CI pipeline workflow" as the latest commit
```

Also check your GitHub repository to confirm the `.github/workflows/ci.yml` file appears. Since the pipeline triggers on pushes to main, this push will automatically start a pipeline run. Go to the "Actions" tab on your GitHub repository to watch it run and confirm all stages pass.

## Troubleshooting Common Git Issues

If you run into problems with git commands during this guide, check the list below for your error message and the recommended fix.

> **General tip:** Always run `git status` before and after git commands to confirm you're on the right branch and your working directory is in the expected state.

### "fatal: remote origin already exists"

You ran `git remote add origin` more than once. To fix this, update the existing remote URL instead:

```
git remote set-url origin git@github.com:your-username/your-repo-name.git
```

### "error: Your local changes would be overwritten"

You have uncommitted changes and git won't let you switch branches. Either commit your changes first:

```
git add .
git commit -m "WIP"
```

Or stash them temporarily:

```
git stash
git checkout other-branch
# ... do your work, then come back and restore:
git checkout original-branch
git stash pop
```

### "fatal: a branch named 'X' already exists"

The branch was already created. Switch to it without the `-b` flag:

```
git checkout X
```

Or, if you want to start the branch over from scratch, delete it and recreate it:

```
git branch -D X
git checkout -b X
```

### "Everything up-to-date" but changes are not on GitHub

You likely forgot to add or commit before pushing. Check your status and then add and commit:

```
git status              # Check for uncommitted changes
git add .
git commit -m "Your commit message"
git push origin your-branch
```

### "Permission denied (publickey)" or authentication failures on push

Your SSH key is not set up correctly. Work through these checks in order:

1. Verify your key exists: `ls ~/.ssh/id_ed25519.pub` — if this says "No such file," go back to Part 1 Step 2 and generate a key.
2. Make sure the SSH agent is running and has your key:
   ```
   eval "$(ssh-agent -s)"
   ssh-add ~/.ssh/id_ed25519
   ```
3. Test the connection: `ssh -T git@github.com` — you should see "Hi your-username! You've successfully authenticated."
4. If the test fails, confirm that you added your public key to GitHub (Settings > SSH and GPG keys). Copy the output of `cat ~/.ssh/id_ed25519.pub` and add it as a new SSH key.
5. Make sure your remote is using an SSH URL, not HTTPS:
   ```
   git remote -v    # Should show git@github.com:..., not https://
   git remote set-url origin git@github.com:your-username/your-repo-name.git
   ```

### "error: failed to push some refs"

The remote branch has changes that you don't have locally. Pull the remote changes first, then push again:

```
git pull origin your-branch
git push origin your-branch
```

If `git pull` opens a merge commit message in your editor, save and close it to complete the merge.
