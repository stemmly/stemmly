---
title: "Advanced settings"
summary: "Research countries, your own search sites, your own instructions and tasks for the AI, fine-tuning – and sharing it all as a file."
order: 13
---

Stemmly is set up so that you can start right away. If you want to go further, switch on the advanced settings and adapt searching and the AI to your own research.

## Switching them on

1. Open **Settings** at the bottom of the sidebar.
2. In the **General** section, tick **Show advanced settings**.

There is now an **Advanced** section at the top. Anything you change there is marked **changed** and can be undone with **Reset**. If you switch the advanced settings off again, Stemmly behaves as before, but your values are kept.

## Research countries

Under **Research countries**, choose the countries where your ancestors lived, for example Germany and Poland. The globe menu **Search online** then only offers sites for these countries plus the worldwide ones, the matching ones first. You can still switch individual sites on or off in the **Research** section.

## Your own search sites

If you know a site that Stemmly doesn't offer – a society's database or a town archive, say – add it under **Your own search sites**:

1. Click **Add search site** and enter a name.
2. Search the site once for any name and copy the address of the results page.
3. Paste it as the **Search address** and replace the surname with `{surname}`, the given name with `{given}`, a year with `{birthYear}`. All placeholders are listed under **Placeholders**.
4. Below it, Stemmly shows the address it would build for the example person Karl Wegener.

The new site appears in the globe menu after the built-in ones. The first time you open it, Stemmly asks whether searches may go to this site – the site then learns the person's name, years and places. As always, there is no search for people who are probably still alive.

## Instructions for the AI

These settings apply to all three ways of [AI assistance](/en/help/ai-research): copying into a chat, asking directly and AI programs such as Claude Desktop.

- **Your own notes** are added to every request after the fixed rules, for example: "I mainly research in Upper Hesse; prefer the archives in Darmstadt and Marburg."
- **Task texts** replace the built-in text of a task. `{name}` stands for the person.
- **Your own tasks** appear in the **Research with AI** dialog next to the built-in ones, for example "Check emigration". **Behaves like** decides whether the AI may search the web (as for a research plan) or gets an image (as for transcribing).

The answer format and the protection of living people cannot be changed: Stemmly anonymizes living people in the excerpt itself, and you always review suggestions one by one.

## Fine-tuning for Claude

When you ask Claude directly with your own key, you can set:

- **Thinking effort** – low is fast and cheap, very high more thorough and more expensive. "Automatic" chooses by task.
- **Web searches for a research plan** – the most Claude will search; 0 switches web search off.
- **Only search the search sites** – Claude then only searches the sites switched on in the globe menu, including your own.
- **Warn from an estimated cost of** – before sending, Stemmly points out when a request will probably cost more.

## Tools for AI programs

Under **Tools for AI programs (MCP)** you can switch individual tools off. Without **Propose changes**, an AI program can only read your family tree; without **Read photos**, it sees no images.

## Sharing settings

**Export …** saves research countries, search sites, AI instructions, providers, models and fine-tuning in a file. With **Import …** someone else can use them, in the family or a society, say. API keys are never in the file. **Reset all advanced settings** restores the defaults.
