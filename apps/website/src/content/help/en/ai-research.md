---
title: "Research with AI"
summary: "Research plans, reading help for records and life stories – with an AI chat, your own API key (e.g. for Claude) or from AI programs such as Claude Desktop."
order: 12
---

An AI can help you read old handwriting, plan your next research steps or draft a life story. Stemmly gives it an excerpt about the person – and receives its suggestions like a change package from your family: you review each one.

## Turning it on

1. Open **Settings** at the bottom of the sidebar.
2. Switch to the **AI** section and tick **Show AI assistance**.

You then find **Research with AI…** under **More actions** for every person.

## Route 1: through an AI chat of your choice

1. Open a person, for example Karl Wegener, and choose **Research with AI…**.
2. Choose what the AI should do: **Research plan**, **Explain inconsistencies**, **Draft a life story** or **Transcribe a document**.
3. Click **Copy to clipboard** and paste the text into an AI chat, for example Claude or ChatGPT. For a transcription, attach the photo of the record there.
4. Copy the AI's whole answer and paste it under **Paste the AI's answer here**.
5. Click **Review suggestions**. They appear like a package from your family; you accept what is right.

## Route 2: ask an AI directly (your own key)

With your own API key, Stemmly asks the AI directly, without going through a chat. You can choose **Anthropic (Claude)**, **OpenAI (GPT)**, **Google (Gemini)**, **Mistral AI** or **Other service (OpenAI-compatible)** – such as OpenRouter or an AI running on your own computer (Ollama, LM Studio).

1. Under **Settings → AI**, choose the **Provider**, for example Anthropic (Claude).
2. Create an API key there (the link is in the settings), paste it and click **Save key**. It is then kept in your computer's keychain.
3. Choose the **Model**. For Claude, Claude Opus 5.5 is preselected; for other providers, **Load models** shows which ones your key may use.
4. The **Research with AI** dialog now shows, for example, **Ask Claude**. Before sending, Stemmly shows what will be sent – and for Claude, roughly what the request costs.

For a research plan, Claude may search the web and names its sources. Other providers build the plan from the model's own knowledge.

**An AI on your own computer:** choose **Other service (OpenAI-compatible)** and enter its address, for Ollama for example `http://localhost:11434/v1`. A key is usually not needed. Stemmly asks once whether requests may go to this address. The data then does not leave your computer.

## Route 3: from AI programs such as Claude Desktop

AI programs that support the open Model Context Protocol (MCP) can read the open family tree and suggest changes.

1. Under **Settings → AI**, tick **Allow access for AI programs**.
2. For Claude Desktop: click **Save extension for Claude Desktop…** and double-click the saved file – Claude Desktop installs it.
3. For other MCP programs: click **Set up other MCP programs** and copy the entry shown into the program's MCP settings. Node.js must be installed for this.
4. While Stemmly is running, the program can read the open family tree and suggest changes. The suggestions appear in Stemmly for review.

**Recent requests** shows what was looked up.

Your own notes for the AI, adapted task texts, your own tasks and fine-tuning such as the number of web searches are in the [advanced settings](/en/help/advanced-settings).

## What the AI learns – and what it doesn't

- Living people are anonymized in every excerpt. For a person who is probably still alive, Stemmly hands out no excerpt at all.
- Nothing enters your family tree unchecked. What you accept gets the source **AI suggestion (unverified)** – check it against the original.
- AIs make mistakes, especially with old handwriting. Treat their answers as reading help and hints, not as evidence.

What next? Enter sources you find right away with their reference, and record new insights as a [story](/en/help/stories).
