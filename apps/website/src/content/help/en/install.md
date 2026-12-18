---
title: "Installing Stemmly"
summary: "Installing on Windows, macOS and Linux – and what the warning on first start means."
order: 2
---

After this guide, Stemmly will be running on your computer. You will also know why Windows and macOS show a warning on first start and how updates reach you.

## What you need

- Windows 10 or 11
- macOS 13.3 or later (Intel and Apple processors)
- Linux (x64)

You will find the right file on the [download page](/en/download).

## Windows

1. Download the installer and open it.
2. Windows reports “Windows protected your PC”. Click **More info** and then **Run anyway**.
3. Follow the installation. You do not need administrator rights.

## macOS

1. Open the downloaded `.dmg` file and drag Stemmly into the “Applications” folder.
2. Start Stemmly. macOS reports an unverified developer.
3. Open **System Settings → Privacy & Security** and click **Open Anyway** there.

There is more on this, including what you need, in the article [Family tree software for Mac](/en/learn/family-tree-software-mac/).

## Why these warnings?

The installers are not yet registered with Microsoft and Apple. That is why both systems show a warning on first start. If you got the file from our download page, you can continue as described above.

## Linux

- **AppImage** – Make the file executable (in most file managers via a right-click and the file's properties) and run it. There is nothing to install.
- **.deb** – for Debian, Ubuntu and Mint. Install the package with your system's package manager.
- **.rpm** – for Fedora and openSUSE. Here, too, you install it with the package manager.

The article [Family tree software for Linux](/en/learn/family-tree-software-linux/) explains in more detail which package suits your system.

## Updates

Stemmly checks for a new version on startup and tells you about it with a card at the bottom right.

- **Windows, macOS and AppImage:** Click **Update now**. Stemmly downloads the new version and starts with it once you click **Restart**.
- **.deb and .rpm:** The card shows a notice and the button **Go to the download page**. Download the new package there and install it the way you did the first time.

Your family tree stays as it is with every update.

To check for updates, Stemmly asks GitHub for the latest version. Nothing about you or your family tree is sent. If you would rather not have this, open **Settings** and, in the **Updates** section, turn off **Check for a new version on startup**. To check by hand, open **About Stemmly** and click **Check for updates**.

## Checking your download

Every version comes with a file called `SHA256SUMS`. It contains the checksums of all installer files. If you want to be sure, let your system calculate the SHA-256 checksum of the file you downloaded and compare it with the line in `SHA256SUMS`. If the two match, the file is unchanged.

What next? Take your [first steps](/en/help/first-steps) – or bring your family tree over from [MyHeritage](/en/help/move-from-myheritage) or [Ancestry](/en/help/move-from-ancestry).
