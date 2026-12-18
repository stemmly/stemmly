---
title: "GEDCOM 7 and GEDZIP explained simply"
summary: "What GEDCOM 7 and GEDZIP are, what changes compared with GEDCOM 5.5.1, and which format to choose when you pass your family tree on."
order: 5
---

When you export a family tree, there are now often three formats to choose from: GEDCOM 5.5.1, GEDCOM 7 and GEDZIP. Here is how they differ and which one to pick.

## In short

- **GEDCOM 5.5.1** has been the usual format for more than twenty years. Almost every family tree program reads it.
- **GEDCOM 7** is the new version of the standard, published in 2021. Not every program can read it yet.
- **GEDZIP** is a GEDCOM 7 file together with the photos in one single file. The ending is `.gdz`.

What a GEDCOM file is in the first place is explained under [How to open a GEDCOM file](/en/learn/open-gedcom-file/).

## What is new in GEDCOM 7?

For you as a user, little changes: people, families, events, places and sources stay the same. The changes mainly concern how programs store the information.

- **One character set for everyone.** GEDCOM 7 always uses UTF-8. Wrongly displayed accented and special characters, as they occur with older files, are a thing of the past.
- **More precise rules.** The standard leaves programs less room to store the same information in different ways. That makes exchange between programs more reliable.
- **Image crops.** For a photo, you can record which part shows a person, for example for the portrait.
- **Photos in the same file.** With GEDZIP, the pictures travel with the family tree.

## How do I recognize the version?

Not by the ending: GEDCOM 5.5.1 and GEDCOM 7 both end in `.ged`. The version is at the beginning of the file. Open it in a text editor and look for `2 VERS` in the first lines. It says `5.5.1` or `7.0` there.

## Which format should I choose?

- **You do not know which program the recipient uses:** GEDCOM 5.5.1. Almost every program reads it.
- **The recipient can read GEDCOM 7, and the photos should come along:** GEDZIP.
- **The recipient uses Stemmly too:** Send a change package instead. Then they add exactly what they want. [How the exchange works](/en/help/share-with-family/).

## How Stemmly handles them

**Opening:** Stemmly opens GEDCOM 5.5.1, GEDCOM 7 and GEDZIP. It converts a GEDCOM 7 file to GEDCOM 5.5.1 when opening and saves it as a new file. The original stays unchanged. Information that has no place in GEDCOM 5.5.1 is kept in the file. With a GEDZIP file, the pictures go into the `medien` folder next to your family tree.

**Passing on:** Under **Export…** you choose the format: GEDCOM 5.5.1, GEDCOM 7 or GEDZIP. The protection of living people applies to all three. After the export, Stemmly tells you what GEDCOM 7 no longer knows. The steps are under [Passing on a copy and printing](/en/help/share-a-copy/).

## Frequently asked questions

### Do I have to switch to GEDCOM 7?

No. Files in GEDCOM 5.5.1 remain readable, and most programs continue to work with them.

### Why does Stemmly not save in GEDCOM 7 straight away?

Because almost every program reads GEDCOM 5.5.1, but not yet every program reads GEDCOM 7. Your family tree should open everywhere. If you need GEDCOM 7, you export a copy in that format.

### Can I open a GEDZIP file without a suitable program?

Yes. A GEDZIP file is a ZIP archive. With an archive tool you can get at the photos and the GEDCOM file inside.

### Is data lost when changing between the formats?

The usual information is kept. A few things only exist in one of the two formats. After an export to GEDCOM 7, Stemmly tells you what is affected. Your own family tree stays unchanged: what is exported is always a copy.
