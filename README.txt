PJ RGHS One  (v5.0.0)
=====================
One tool for the whole RGHS claim desk: query replies, appeals, reminders, OPD claims, payments, daily sheet.

INSTALL (PC, Chrome)
  1. Unzip. You get a folder "pj-rghs-one" with manifest.json inside. Keep the folder: Chrome runs the tool from it.
  2. Old PJ tool installed? First make a backup there (Daily sheet page > Backup), then turn it OFF.
     Remove it only after the new one works for you.
  3. chrome://extensions > "Developer mode" ON > "Load unpacked" > choose the "pj-rghs-one" folder.
  4. Pin it: puzzle icon > pin "PJ RGHS One". Press F5 on RGHS and hospital software tabs that are open.
  5. Toolbar icon > "Aaj ka kaam kholein" > Settings: fill the hospital name and ID (the appeal letter needs them),
     then "Backup kholein" for the old data.

PEHLE DIN (first day)
  1. RGHS Transaction ID Tracker: search the last months. Rejected TIDs become appeal cases.
  2. RGHS Payment Tracker: search the dates. Less-paid IPD / Day Care TIDs become appeal cases.
  3. RGHS Claim Query Panel: the "Auto reply" panel > "Sab query padhein".
  4. Hospital software: open the report. The bill of every TID is saved and compared with the claim.

QUERY KA AUTO REPLY
  1. PJ RGHS One > Query > choose the TID. The question is sorted and the reply is written in English.
  2. Add the documents it asks for (PDF or photo), or "Scan folder jodein": files whose name or folder has the TID or
     MR number go to the right case. One PDF is made, with the size limit of Settings.
  3. "Portal mein bharein": the TID is opened, the reply is typed and the PDF is put in the form.
  4. YOU check it and press the portal's Submit. The case is then marked as sent and the next ready one opens.
  A blank like [Doctor ka clinical reason] means the tool does not know this. It never makes up a medical reason.
  When the claim and the hospital bill are different, the reply is stopped until that is corrected.

AUTO APPEAL
  Reject / less paid -> case opens by itself with a letter, the reason and the documents needed.
  Rejected again -> the next round opens by itself (up to 3; change it in Settings > "Zyada se zyada appeal").
  Less-paid appeal on the portal is only for IPD / Day Care.

SUCHNA (notifications)
  New query, reject, less paid, last days, payment received. On the screen (Chrome must be running), on the toolbar badge
  and in the Suchna list. Nothing is read from the portal by itself: open / search the portal pages once a day.

DIN KI LIMIT (deadlines)
  Query 15 days, appeal 7 days, upload 72 hours, PDF size: Settings shows where each number comes from.
  Compare them with the newest RGHS order (TAT circular 13-04-2026, SOP 03-06-2026) and correct them there.

HOSPITAL SOFTWARE
  Hospedia (117.211.8.251) works at once. Another software: Settings > Hospital software > link > "Jodein" > Allow.
  Its report must have a TID column and an item column; type their names there if they are different.

PHONE
  Open one.html from the web link in Chrome > menu > "Add to Home screen". On the PC: Settings > Backup banayein;
  on the phone: Backup kholein. A case can also be typed in on the phone ("Naya case").
  The older phone app: https://preview--rghs-daily-effectiv.apper.so

NOT TESTED YET
  The query and appeal pages were tested on copies of the portal pages, not on the live portal with a hospital login.
  Do the first two TIDs slowly and compare every box before Submit.

EVERY DAY - THE DAILY SHEET (no more copy-paste)
  1. RGHS: open the Transaction ID Tracker (tmsBisTrack1 has Gender / Age / Card No.) and search the dates.
     All pages of the table are read and saved. The panel shows "✓ N saved".
  2. RGHS: open the Payment Tracker once (optional). Paid / approved / UTR are saved.
  3. Hospedia: Reports > Panel Wise Invoice Summary > RGHS NEW > Panel Business Detailed > dates >
     VIEW ON SCREEN. The bill breakdown of every TID is saved by itself ("✓ N TIDs saved for the daily sheet").
  4. Toolbar icon > "Daily sheet" (or the green sheet button on the tracker panel).
     Pick the month > "Download month Excel".
  The file (e.g. RGHS_OCT_26_OPD.xlsx) has the same sheets and columns as your hand-made one:
     1 .. 31   CLAIMSUBMISSIONYEAR ... TREATING DOCTOR NAME (from RGHS), PANEL, CONSULT, X RAY, CT SCAN,
               USG, CBCT, OPG, OCT, OTHERS (from Hospedia), DIFF = I-K and LAB = I-(M..T) as Excel formulas
     Summary   day totals, column totals, doctor-wise count
     Check     TIDs with no Hospedia bill, amount different (DIFF), Hospedia bill not in RGHS, missing details
     Payments  paid / approved / deduction / UTR (when the Payment Tracker was opened)
  The page also shows a calendar of the month, each day's rows, and the same checks on screen.

  How Hospedia items go into columns:
     APPOINTMENT / consultation -> CONSULT      CBCT, cone beam, "CT SCAN DENTAL" -> CBCT
     OPG -> OPG     OCT -> OCT     other CT -> CT SCAN     USG / ultrasound / doppler -> USG
     X-RAY -> X RAY     LAB / pathology tests -> LAB     anything else (ECG, physio, procedures) -> OTHERS
  LAB in the sheet is the formula I-(M..T), exactly like your sheet.

OPD CLAIM FILLER (same as before)
  Hospedia report -> "Make RGHS claim list" -> RGHS OPD page -> PJ panel bottom right ->
  "⬇ Hospedia", "📁 Scan folder", step 3 "Text", "▶ Fill next TID". You check and press
  FINAL CLAIM SUBMISSION yourself - the tool never presses SAVE or FINAL.
  Toolbar icon > "OPD claims": on the OPD page it shows / hides the panel; on Hospedia it makes the list.
  Keys: Alt+N fill next, Alt+T type text, Alt+M minimise, Ctrl+Enter save text & next.

CLAIM STATUS (same as before)
  Tracker panel: click any number to filter the portal table. Calendar = quick dates.
  Copy = WhatsApp summary. Red badge in the top bar = TIDs waiting for upload.

DAILY SHEET ON THE PHONE
  Phone app (made with Apper):  https://preview--rghs-daily-effectiv.apper.so
  Open it in Chrome on the phone, then browser menu > "Add to Home screen".
  (The app/ folder of this extension is the same app for offline use; it can also be hosted on
  GitHub Pages: Settings > Pages > branch main / root -> https://pawanjeetchorotiya.github.io/pj/app/ )
  Bring data to the phone in any of these ways (button "Import files"):
    - the Transaction ID Tracker Excel downloaded from RGHS
    - the Hospedia report exported to Excel
    - an older daily sheet (like RGHS_OCT_26_OPD.xlsx)
    - a backup made on the PC: Daily sheet page > "Data on this device" > "Backup (JSON)"
  It shows the same calendar, checks and makes the same month Excel.

PRIVACY
  Everything stays in this Chrome (or on the phone). No patient data is sent anywhere.
  A backup file has patient data: keep it with you. The added documents are not in the backup.
  Never put a backup, a real sheet or a patient file in this GitHub repository: it is public.
