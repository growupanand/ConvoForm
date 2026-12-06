# ConvoForm

<div align="center">

**Turn Forms into Conversations with AI**

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Discord](https://img.shields.io/discord/1250384369118347376?logo=discord&label=Discord)](https://discord.gg/aeYtKyn2E2)

[Documentation](https://docs.convoform.com)

</div>

## 🚀 About

ConvoForm transforms traditional, static forms into interactive, AI-powered conversational experiences. It makes data collection engaging and intuitive—like talking to a human, but scalable.

### Key Features

- **AI-Powered Generation**: Describe your needs, and let AI build the form for you.
- **Conversational Interface**: Users answer questions in a chat format rather than filling out input fields.
- **Smart Validation**: AI validates responses in real-time and asks follow-up questions if needed.
- **Real-Time Editor**: See changes instantly as you edit your form.
- **Customizable**: Brand your submission pages to match your identity.

## 📚 Documentation

Visit our **[Documentation Site](https://docs.convoform.com)** for detailed guides, concepts, and API references.

- **[Getting Started / Self Hosting](https://docs.convoform.com/getting-started/self-hosting)**
- **[Conversation Flow Concepts](https://docs.convoform.com/concepts/conversation-flow)**

## 🛠️ Quick Start (Local Development)

### Prerequisites

- [Node.js](https://nodejs.org/) (v22+)
- [pnpm](https://pnpm.io/) (v10.8.1)
- [Bun](https://bun.sh/) (v1.2+ — runs unit tests)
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
   pnpm install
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
   pnpm run dev
   ```

Visit `http://localhost:3000` for the web app, `http://localhost:3001` for the documentation, `http://localhost:8787/healthcheck` for the realtime server, and `http://localhost:4001` for the channels server (Telegram webhooks).

## 🤝 Contributing

We love contributions! Please read our [Contributing Guide](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

To report a security vulnerability, see [SECURITY.md](SECURITY.md).

## 📄 License

This project is open-sourced under the [Apache License 2.0](LICENSE).

