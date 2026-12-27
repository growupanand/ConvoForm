# ConvoForm

<div align="center">

**Forms that talk back.**

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Discord](https://img.shields.io/discord/1250384369118347376?logo=discord&label=Discord)](https://discord.gg/aeYtKyn2E2)

[Website](https://www.convoform.com) · [Try a live form](https://www.convoform.com/view/demo) · [Documentation](https://docs.convoform.com) · [Changelog](https://www.convoform.com/changelog)

<img src="apps/web/public/images/changelog/v0-21-0-answers.webp" alt="Four phones showing a number question, a photo answer, a video being recorded and a list of contacts" width="800">

[Watch the one-minute tour](https://media.convoform.com/changelog/v0-21-0.mp4)

</div>

## 🚀 About

ConvoForm turns a static form into a short conversation. It asks one question at a time and follows up when an answer is unclear, before the answer is saved. An illustrative example:

> **ConvoForm:** What's your budget?<br>
> **Priya:** around 20<br>
> **ConvoForm:** Is that ₹20 lakh a year, or in total?

You get structured answers you can act on, along with the full conversation.

### Key Features

- **AI drafts the form**: Describe what you need, or start from a Google Form, a Google Sheet or an Excel file. Then edit the draft and publish it.
- **Follow-up questions**: When an answer doesn't fit the question, the form asks again, up to two times in a row.
- **Nine answer types**: Text, number, multiple choice, date, rating, file, photo, recorded video and repeating groups.
- **English and Hindi**: Offer one form in both languages.
- **Your look and tone**: Pick a theme, change colors and text size, and choose how the AI speaks.
- **Personal links**: Add hidden details to a link, or create links in bulk from a CSV or Excel file.
- **Analytics**: See how many people finish and which question loses the most people.
- **Answers where you need them**: Google Sheets, Excel, CSV export and signed webhooks. Forms also run on Telegram.
- **Self-hostable**: Run it on your own server with Docker.

## 📚 Documentation

The **[documentation site](https://docs.convoform.com)** has setup guides and explains how ConvoForm works.

- **[Quickstart](https://docs.convoform.com/quickstart)**
- **[How it works](https://docs.convoform.com/how-it-works)**
- **[Answer types](https://docs.convoform.com/build/answer-types)**
- **[Google Sheets](https://docs.convoform.com/integrations/google-sheets)** and **[webhooks](https://docs.convoform.com/integrations/webhooks)**
- **[Self-hosting](https://docs.convoform.com/self-hosting)**
- **[AI models](https://docs.convoform.com/self-hosting/ai-models)**

## 🛠️ Quick Start (Local Development)

### Prerequisites

- [Node.js](https://nodejs.org/) (v22.15+)
- [Bun](https://bun.sh/) (v1.4.4+)
- PostgreSQL (local or hosted — the app validates `DATABASE_URL` at startup)
- [Docker](https://www.docker.com/) (optional, for self-hosting)

### Installation

1. **Clone the repo**
   ```bash
   git clone https://github.com/growupanand/ConvoForm.git
   cd ConvoForm
   ```

2. **Install dependencies**
   ```bash
   bun install
   ```

3. **Configure Environment**
   ```bash
   cp .env.example .env
   # Fill in the required keys in .env (the comments in .env.example explain each one):
   # AI provider, built-in auth (BETTER_AUTH_SECRET), Resend email, database URL, etc.
   # IMPORTANT: generate a strong ENCRYPTION_KEY for securing integration tokens.
   # You can generate one using `openssl rand -hex 32`
   # To let organizations use their own AI keys, also set AI_CREDENTIALS_MASTER_KEY
   # (`openssl rand -base64 32`). Keep it server-side only.
   ```

4. **Run Development Server**
   ```bash
   bun run dev
   ```

   No database yet? With Docker running, `bun run db:local` starts a local Postgres with a test user and a demo form, and `bun run dev:local` runs the app against it. See [`packages/e2e/README.md`](packages/e2e/README.md#local-database).

Visit `http://localhost:3000` for the web app, `http://localhost:3001` for the documentation, `http://localhost:8787/healthcheck` for the realtime server, and `http://localhost:4001` for the channels server (Telegram webhooks).

## 🤝 Contributing

We love contributions! Please read our [Contributing Guide](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

To report a security vulnerability, see [SECURITY.md](SECURITY.md).

## 📄 License

This project is open-sourced under the [Apache License 2.0](LICENSE).

