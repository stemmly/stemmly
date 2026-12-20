---
title: "Backing up your data"
summary: "Where your family tree and photos live – and how a simple copy backs up everything."
order: 7
---

Your family tree lives on your computer, not with us. Here you will learn which files it consists of and how to back it up.

## What your family tree consists of

You chose the location yourself when you created the tree. The start screen shows the full path under **Recently opened**. In that folder you will find:

- **The file ending in `.ged`** – your family tree: all people, families, events, notes, stories and sources. You chose the name yourself, for example `wegener.ged`.
- **The `medien` folder** – your photos. Stemmly creates it next to the file as soon as you add the first photo.
- **The companion file `<name>.ged.stemmly.json`** (in the example `wegener.ged.stemmly.json`) – settings for this family tree, for example the findings you have marked as checked and who you have already shared with.
- **The `Stemmly-Backups` folder** – automatic backups, more on these in a moment.

## Automatic backups

A slip, a bug in the program or an AI program that edits the file the wrong way – and a lot of work could be gone. That is why Stemmly keeps copies of your file in the `Stemmly-Backups` folder next to your family tree before changes:

- **once a day**, before you save for the first time – so with the state before that day’s changes,
- **before risky actions** such as merging people, accepting a change package or suggestions from an AI, a repair under “Check” or merging places,
- **when another program has changed the file** since Stemmly last saved it – also when you overwrite such changes.

The copies are named like your file plus date and time, for example `wegener.ged__2026-12-20_0912.ged`. They are ordinary GEDCOM files that any family tree program can open.

So that the folder does not grow forever, Stemmly thins out older copies: the copies of the last seven days with changes are kept, before that one per week for four weeks and one per month for a year.

### The guard against data loss

If many entries are suddenly missing when you save – a large part of the people, for example – Stemmly asks first. If you save anyway, a **protected copy** of the previous state is made. Stemmly never deletes protected copies (`__keep` in the name) on its own.

### Getting an earlier state back

Under **More actions (⋯) → Backups…** you see all copies of your file with time and size. Choose one, and Stemmly shows how many people it contains and what has changed since. Then you can:

- **Open as copy** – look at the earlier state without changing your file. “Save” then creates a new file.
- **Restore** – replace your file with this state. The current state is backed up as a protected copy first, so you can always go back.

**Show folder** opens the `Stemmly-Backups` folder in your file manager, **Delete all…** removes all copies of this file.

### Turning it off

In the **Settings** under **Backups** you can turn the automatic copies off. We do not recommend it: Stemmly will then only make a copy when you overwrite changes made by another program.

> The copies are on the same drive as your family tree. They help after a slip – but not if the computer breaks or is lost. For that you also need a backup as described in the next section.

> **Privacy:** The copies contain everything, including details of living people. If you delete details at someone’s request, delete the backups too. If your family tree is in a cloud folder (Dropbox or OneDrive, for example), the copies are uploaded as well.

Photos in the `medien` folder are not part of these copies – the full backup below takes care of them.

Earlier versions of Stemmly made backups ending in `.bak` next to the file (`.bak`, `.bak.1` …). No new ones are made; you can delete the existing ones once you no longer need them.

## Making a full backup

Copy the whole folder with your family tree – that is, the `.ged` file, the `medien` folder, the companion file and the `Stemmly-Backups` folder. That is already a complete backup.

1. Save in Stemmly (Ctrl+S) and close the file.
2. Copy the folder to a USB stick or an external drive.
3. Do this regularly, for example after every longer session of work on your tree.

> Tip: Keep your family tree in a folder of its own, for example “Family tree” in your documents. Then everything is in one place and you do not copy anything unnecessary.

To restore, copy the folder back and open the `.ged` file with **Open a file**.

## Moving to a new computer

Just as simple: install Stemmly on the new computer, copy the folder across and open the `.ged` file.

## You are not locked in

The `.ged` file is a GEDCOM file. GEDCOM is an open standard that practically every family tree program can read. Stemmly works directly with this file and saves without loss: details from other programs that Stemmly does not know are kept. If you ever want to switch, you simply take your file with you.

There is no user account, and Stemmly does not send your family tree anywhere. You can read more under [privacy](/en/privacy).

What next? Pass on a [copy that protects living people](/en/help/share-a-copy), or exchange findings [with your family](/en/help/share-with-family).
