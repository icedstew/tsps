# Shattered Relics: what we don't have

Facts about Leagues III (19 January - 16 March 2022) with no source we could find. Each says what
the server does instead. Add the source here when one turns up. What is built is in
[leagues.md](leagues.md), "Shattered Relics".

## No live recordings at all

The rsprox database (https://rsprox.net/database, searched 2026-11-29) starts at revision 223
(July 2024). A search for the league's side panel (interface 736) and fragments screen (735) finds
no submission. Sage's Renown's varp (3276) appears in three revision 227 recordings from Leagues V,
which say nothing about Leagues III.

So no packet order, interface event mask, varp timing, sound, animation or game message for this
league is confirmed. What we send comes from the cache's client scripts.

## Messages written by this server

- A tier's new fragment: "You've received a new fragment: {name}."
- Fragment changes away from a bank, the locked boss line, and the other lines marked "ours" in
  leagues.md.

## Rules with no source

| Unknown | What we do |
| --- | --- |
| The exact arrival and Home Teleport tile in Catherby, and the home teleport's animation | The tile east of the Sage; the spellbook's usual cast |
| How the tier 6 Slayer task choice looked, and whether a boss task could be picked | A chatbox menu of every task the master could assign; the Boss row offers one rolled boss |
| The tutorial's highlighted walkthroughs in the task list, unlocks and fragments screens, and whether the class is chosen before or during it | No highlights; the class is chosen first |
| Waystones: their facing, interface (the Wiki shows one of their own; its id is unknown), messages, teleport animation and arrival tiles | Facing 0, a chatbox menu, our messages, the usual teleport, the open tile beside each stone |
| Fragment drop rates, by XP and by an NPC's hitpoints | Our rates (`fragmentDrops`) |
| Where miscellaneous fragments come from | Only `::fragment` gives them |
| How far "near a bank chest" or the Sage reaches | 8 tiles |
| Amounts of the class choice's starter items | Our amounts |
| Which random fragment a tier gives when all of its kind are owned | One below level 3 gains duplicate XP; none if all are level 3 |
| Whether a tier's "random" fragment can be one already owned | Unowned ones first |
| How Rune Escape redistributes the removed runes' odds | The others keep their relative odds |
| Venomaster's poison chance | 25% |
| Why the 16 March 2022 cache's enum 2671 holds twice the paid points (10, 10, 50, 100, 250, 500) | Wiki points |
| Whether the points were doubled or halved at some time during the league | Final Wiki values for the whole league |

## Task triggers that are looser than the task

| Task | What counts |
| --- | --- |
| Make a 4 dose potion (with an Amulet of Chemistry or Mixologist) | The Amulet of Chemistry's extra dose; whether a Mixologist potion counts is untested |
| Defeat a Scarab Mage in the Sophanem Dungeon | Any Scarab Mage |
| Receive a Slayer Task from a master "in" a place | That master anywhere |
| "…in Lumbridge" | Anywhere in Misthalin |
| A pickpocket, theft or kill "in" a place only that subject lives in (H.A.M. members, the Tea Stall, Fossil Island wyverns, Fenkenstrain's Experiments, Ghasts) | The subject anywhere |
| Combat Achievement counts, and "all" of a tier | The achievements this cache has, which include ones added after 2022, so "all" of a tier is more than in 2022 |
| Complete a lap of any Rooftop Agility Course | The nine rooftop courses (not the Gnome Stronghold's) |

## Tasks nothing completes yet

About 172 of 1,260 (`yarn generate:league-tasks` lists the unmapped kill tasks).

## Content with nothing to build from

- **Intro cutscene (734):** the cache holds only static models; the sequence was the server's. The
  Wiki has the seven captions and animated GIFs of the pages, which don't give camera or timing.
- **Requirements text and drop rates** the Wiki marks "See quest page" or omits.

## Checked in the web client (2026-11-29, headless)

Also the whole tutorial from a new character, the Info, Unlocks and Fragments screens, equipping
a fragment in a bank, and two waystones: activating and travelling between them.

The class choice, side panel, task list from its Tasks button (1,260 rows, Beginner icons), the
six-tier dropdown, the Master filter (61 tasks), completed rows, points, Renown, the next-slot bar
and the tier 2 fragment. The list also shows this cache's "Pacts" filter, which belongs to
Demonic Pacts; whether the 2022 interface can be reproduced without it is unknown.
