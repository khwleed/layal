# Demo sequence (about 3 minutes 30 seconds)

The demo uses the normal app, with no separate demo mode to switch on. You follow **Al Demo Masjid** just as a worshipper follows their own masjid. Al Demo Masjid is fictional. Its Ramadan 2027 schedule, imams and notes are simulated and labelled ("Demo schedule" badge, notes and announcement). It runs on a fixed simulated date: **Sunday 21 February 2027, night 15 of Ramadan**. Every other masjid on the map is a real London listing from OpenStreetMap. Where a detail isn't known, it shows Unknown or a labelled estimate.

Open the public URL in a fresh incognito window. You need no account until step 6.

| # | Time | Do | Say / show |
|---|---|---|---|
| 1 | 0:00 | Open `/`. | "Know what your imam will recite tonight." There are two ways in: **Follow your masjid** for worshippers and **Register your masjid** for masjid teams. |
| 2 | 0:15 | Click **Follow your masjid**, search **demo**, pick **Al Demo Masjid**, then **Start following**. On the optional Quran ID step, click **Maybe later**. | This is the same onboarding every worshipper sees, with no sign-up wall. The masjid page opens on **night 15**: tonight is Al-Isra 31 – Al-Kahf 110 (*planned*), with the imam's note and the latest schedule update ("read 20 ayat more than planned; kept the khatm night"). Every simulated detail is labelled as a demo. |
| 3 | 0:40 | Open **Discover** (map icon). | The Tonight panel for the masjid you follow is at the top. Below it, the map and list show Al Demo Masjid next to 62 real London masajid. Real masajid that haven't published a plan show "Unclaimed listing" and **Unknown**, and rakaat marked `~` are estimates. Results are sorted by distance and never ranked by merit. |
| 4 | 0:55 | Type **Maryam**. | Search by Quran portion. The list narrows to masajid reciting Surah Maryam from tonight on, and says when: "Surah Maryam: night 16, Mon 22 Feb". |
| 5 | 1:05 | Open Al Demo Masjid's night 15 and click **Read & listen**. | The minutes needed to read or listen before Taraweeh. Uthmani Arabic and Saheeh International come from the Quran Foundation API. Switch to اردو. Press **Listen**: one player at the bottom highlights the verse, and the reciter can be changed. Open **Tafsir** on a verse to show Ibn Kathir from Quran Foundation. |
| 6 | 1:45 | Under **After Taraweeh**, click **Create a free account** and sign up with any email. Back on night 15, tap **I prayed here**. Then open night 10 from the Ramadan calendar and tap **I prayed here** again. | The follow from step 2 moves into the new account. Attendance is private: the masjid never sees who attended. |
| 7 | 2:10 | Open **My Quran**. | The rosette shows 30 juz. Each wedge's bands are the actual confirmed, estimated, read, coming-up and missing shares. Night 10 was recorded by the masjid, so it counts as *confirmed*. Night 15 is still only planned, so it counts as *estimated*. Overlaps between masajid count once. Tap a hollow wedge to see the exact verse ranges, then **Read** or **Listen** now. |
| 8 | 2:40 | Go to `/` and click **Register your masjid**. Fill in a name, rakaat and a first night, then on **Pace** pick **Finish on the 27th**. **Stop here: don't publish.** | The masjid team's side. There's no sign-up wall: the account step comes last. The pace preview draws every night's portion before anything is saved. |
| 9 | 3:10 | Back on Al Demo Masjid, open **QR poster**. | A printable poster for the entrance. One scan and the whole congregation can follow the schedule. |

Tips:

- Rehearse once in a separate incognito window. Each new window starts fresh.
- The account from step 6 is a real account on the live site. Use a throwaway address.
- To add Quran ID, run `docs/QURAN_ID.md`'s script at step 2: click **Continue with Quran ID** instead of **Maybe later**.

## What the live demo no longer shows

- **The imam re-plan ("Stopped elsewhere").** Visitors don't manage Al Demo Masjid, because everyone shares it. The shared demo accounts are read-only, and the old private guest copy ("Explore the demo") has been removed from the UI. The re-planning logic (`src/lib/schedule.ts`, `src/components/admin/RecordNight.tsx`) is still covered by the schedule-continuity tests. A masjid's own team uses it after registering.
- **Compare.** It works, but an unclaimed listing currently shows "0 + 0 witr" for rakaat instead of Unknown, so it is left out of the script until that is fixed.
