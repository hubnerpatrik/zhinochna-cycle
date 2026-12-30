# Changelog

All notable changes to **Cycle Tracker** are documented here.

The project follows [Semantic Versioning](https://semver.org/) during active pre-1.0 development.

Stable releases are published from `main` and tagged as:

```text
vMAJOR.MINOR.PATCH
```

---

## Unreleased
- Variant D (`?ui=d`): windows, menus and forms are easier to use on a phone. A sheet with a text field now rises above the on-screen keyboard instead of sitting under it, and the field being typed in stays in sight. Each sheet's buttons share one wide row at the bottom, in reach of the thumb, and stay there while a long sheet (What's new, My Profile, New map, Settings on a small phone) scrolls; long sheets open at their top. The title of Settings, a map's menu, Rename, Download and Import stays inside the sheet, so it no longer runs above the screen on small phones or under the pull grip. Download map says what each file is for (PDF: chart and table to print, Excel: table for a spreadsheet app, JSON: backup of the whole map). The age field in New map opens the number keys, and My Profile no longer opens the keyboard by itself. Desktop and the classic look are unchanged.
- Variant D (`?ui=d`): no colours of the classic look are left in the new one. Selected text (for example after dragging across the time picker) was coral or pink and is now the garden's teal; the typing cursor was coral and now has the letters' colour; focus rings on dialog buttons and the fertile-range calendar were coral and are now ink (snow in Dark mode); the field border in dialogs opened from the chart turned pink on focus; and the cycle summary's error text used the classic brick red instead of the garden's crimson. Hovering a field in the new look (for example the big temperature on the day page) no longer turns it into a white box with a grey border. The classic look is unchanged.
- Variant D (`?ui=d`) on phones: the garden and the month flower keep their main actions in an ink tab bar on the bottom edge, under the thumb, like the chart's tools and the day page's Save. In the garden the bar holds New map, Download, Edit and Open map (the Download and Edit tags no longer cover the flower), and a row of diamonds above it shows which map of how many is in front (tap one to bring it forward; swiping still works). In the month the bar holds Previous, Open petal and Next, so they no longer get squeezed under the fan on small phones; the legend folds away under "Key" and opens over the fan, which gets more room. The bar steps aside behind the day page. Wider windows are unchanged.
- Variant D (`?ui=d`): in the garden, the flower in front no longer lights up one of its stem leaves in lime. Both leaves stay the same green as on every other flower.
- Variant D (`?ui=d`): downloading and importing are clearly separate. Download map (a map's Download tag or its Edit menu) only downloads: PDF, Excel or JSON, without the import note; on desktops the second row of the same buttons ("Send to an app") is gone, phones keep it under a "Save the file" row. The top-bar tag and the Settings row are now Import a map, with their own icon (an arrow entering a page), and open a sheet that only imports.
- Variant D (`?ui=d`): Settings rows are in a logical order, in three groups with a small gap between them: Import a map first, then the look and feel (Dark/Light mode, Pause garden motion, vibration on phones), then help and the app (tips, What's new, Changelog, Install app). Nothing else changed.
- Variant D (`?ui=d`): the day page is easier to fill in on a phone. The big date now scrolls away with the form, so the observations get the whole sheet (about 40 % more room at 390 px). A rail of the section numerals I–V stays at the top: a tap jumps to that section, the section being read is lit, a teal stroke marks sections that hold an observation, and once the date has scrolled away the rail shows the day number. Save has the bottom bar to itself, full width; Clear day moved under the last section. Choices, Yes/No switches, the − / + temperature keys and Save now answer with a short vibration on Android phones. Desktop is unchanged.
- Variant D (`?ui=d`): the chart is easier to use on a phone. Its tools are a bar on the bottom edge, above the home bar: Coverlines, Markers, Cross cells, Fertile range and Save Map, each an icon with a short name under it, all in one row (on a 320 px phone the old strip took three rows over the chart). An open tool turns the bar into its hint with large Cancel / Save buttons. Zoom (− 100 % +) sits on the chart's top corner and stays there while a tool is on. The day's Edit Day, Open the petal and Day Info and the steps to the cycle before and after are 44 px tall; Edit Day, the main one, is highlighted, and the next cycle sits on the right, where a swipe brings it from. Long row names beside the chart ("Additional symptoms", "Height / Opening") take two lines instead of ending in "…". Desktop and the classic look are unchanged.
- Time pickers: the hour and minute columns can be grabbed with the mouse and dragged, as with a finger on a phone. A quick flick keeps them turning and slowing down; the number left in the middle is chosen. A plain click on a number still picks it. Works in the new look's day page and new-map sheet and in the classic time picker; nothing looks different.
- Variant D (`?ui=d`): Settings rows are in a logical order, in three groups with a small gap between them: Import & export first, then the look and feel (Dark/Light mode, Pause garden motion, vibration on phones), then help and the app (tips, What's new, Changelog, Install app). Nothing else changed.
- Variant D (`?ui=d`): the day page asks "Different measurement time" again, as the classic editor does. The map's usual measurement time applies unless the switch is on; only then the time field slides in under it, with the shift against the usual time. A time typed and then switched off is not saved.
- Variant D (`?ui=d`): opening a flower into its month looks clean. The fan used to start as a whole flower and then fold into a half fan, so the petals of its other half swung through the bottom of the fan and, on phones, the whole fan spun a quarter turn; the stem also stood in its final place while the head was still flying in from the garden. Now the head flies in, the fan opens from the top as it does when you switch months, and the stem grows out of the head once it has landed.
- Variant D (`?ui=d`): a window opened from a menu goes back to that menu. Settings → What's new and Settings → Import & export, and a map's menu → Download map and Rename map now have a Back button (it said Close or Cancel and closed everything); Back, Esc and pulling the sheet down on a phone return to the menu with the focus on the row you came from. A click outside still closes it all, and a window opened straight from its own tag (What's new, a flower's Download) still says Close. The classic look is unchanged.
- Variant D (`?ui=d`): picking an option in a drop-down (for example Measurement method in New map or map settings) closes the list. It used to flicker and open again, because the click reached the field's label. The list now fades out briefly after a pick, so the swathe is seen landing on the chosen option, and the phone gives a short tap.
- Variant D (`?ui=d`): the big ring around the garden's centred flower ("Circle of spring") is centred on the flower on every screen. It used to stand at a fixed place on the screen, so it sat slightly off the flower at 1440 × 900 and far off on other shapes (about 180 px on a portrait tablet, 100 px on an ultrawide screen).
- Classic chart: days recorded before the map's first period no longer count as cycle days 1, 2, 3… of the first cycle. They show no cycle day number, form their own group separated from the first cycle by the red cycle line, and the temperature line no longer joins them to the first cycle. A very long map (about two years of days) no longer turns the whole chart blank: the canvas is drawn at a slightly lower sharpness instead of past the browser's size limit.
- Importing a map you exported from your own account (JSON, PDF or Excel) brings it back as your own map: it counts in your cycle summary history and its settings can be edited. It is recognised by your profile name; a map from anyone else, or one that was already someone else's, stays read-only as before.
- PDF and Excel: days before the first recorded period no longer get cycle day numbers 1, 2, 3…, which looked like the start of a cycle. They are left blank, as in the calendar and the new look.
- Variant D (`?ui=d`): smoother on phones. Opening and closing the chart, the day page and the month no longer freeze for a moment at the start (on a slowed-down phone test the longest pause went from 0.5 s to 0.2 s): the garden no longer redraws the whole stage two or three times per change, nor when the hidden classic page re-renders under it. Running a finger along the month's petals does about half the work per day (focus no longer chases the finger). Nothing looks different and nothing is saved differently.
- Variant D (`?ui=d`): more dark-on-dark text fixed in Dark mode. Fertile range shows its day numbers and weekdays (they were dark on the dark window). In the classic editors and sheets opened from the garden, field errors ("Fill in this field."), the red tint of a field with an error and selected text are readable on the night. On phones the month panel's text no longer scrolls under the torn bottom edge of the paper, where it ran dark on dark.
- Variant D (`?ui=d`): the chart on phones. A finger held on the plot reads the days under it as it slides: a label above the finger shows the temperature, date and cycle day, the phone ticks on each day, and lifting the finger chooses that day. Two fingers zoom the plot (it stretches with them and lands on the nearest zoom step). A quick sideways swipe over the heading steps to the cycle before or after, which slides in from that side. While the day readout is scrolled away, a bar under the top bar keeps the chosen day with its temperature and an Edit Day link. The heading is tighter, so the plot starts on the first screen. Coverlines are easier to grab with a finger, and the cell, coverline and marker tools zoom in until a day is wide enough to tap. A phone on its side gets title and day side by side and a plot that fits the screen height. Every gesture keeps its button (− / +, ‹ ›, a tap). Desktop and the classic look are unchanged.
- Variant D (`?ui=d`): easier in one hand on a phone. A swipe walks the garden map by map and the day page day by day; on the month flower the finger runs along the petals, one day per petal. Each step answers with a short vibration where the phone supports it, and a step past the end knocks softly. Swipes that start at the screen edge stay the phone's back gesture, up and down still scrolls, and every swipe also has its button. Dialogs stand on the bottom edge on phones and close when pulled down. Small fixes: on 320–375 px phones of low height the Open petal, Previous and Next buttons were hidden under the month flower and a long month name ran off the day page; small tags get a 44 px touch area; the header keeps clear of the notch; text fields show a Done key. Desktop and the classic look are unchanged.
- Variant D (`?ui=d`): with reduced motion turned on, the big year shown when the garden steps into another year sits in the middle of the screen again; on phones it ran off the right edge.
- Variant D (`?ui=d`): in Dark mode the chart's tool hint ("Tap the chart to place coverlines…") is light on the black tool strip again; it was dark ink on black. The keyboard focus ring in the strip turned dark the same way and is light too. The chart's cycle-day numbers are slightly darker in Light mode and lighter in Dark mode, so they are easy to read. Light mode and the classic look are otherwise unchanged.
- Variant D (`?ui=d`): years on the garden line. Where a new year starts, a small year plate lies on the line between the two maps (it steps aside or hides wherever it would cover a flower, a name or the map's caption), and the timeline names the year. Arrow keys and the wheel meet a wall at the end of a year: the first step bumps softly, the next one crosses with the new year shown big. Choosing a map or a year directly (a click on a flower, the timeline, Home / End, PageUp / PageDown) goes straight there and shows the new year the same way. Nothing is folded away or saved differently.
- Variant D (`?ui=d`): the chart draws the BBT, mucus and cervix markers in the colours of the Markers dialog's buttons (gold, blue, orange) instead of one teal, a shade deeper in Light mode and lighter in Dark mode so they stay readable.
- Variant D (`?ui=d`): every map can be downloaded right from its flower, as from its card in classic My Maps. A Download tag hangs beside Edit on the flower (on hover or keyboard focus, on phones on the centred flower), and the map's Edit menu starts with Download map, also inside a map. Both open a short sheet with PDF, Excel and JSON for that map; the active map does not change.
- Variant D (`?ui=d`): the Markers dialog's three peak types each have their own colour taken from Metaphor: BBT gold, Mucus blue, Cervix flame orange. An unchosen type is a tinted plate with a bar in its colour along the bottom; the chosen one is filled with its colour. The classic look is unchanged.
- Variant D (`?ui=d`): chart fixes. Reloading the page on the chart no longer ends in “Unable to connect”. Crossing a cell no longer rescales the plot under the pointer, so a second click uncrosses the same cell (coverlines likewise stay where they are dropped until the tool ends). On phones a finger drags a coverline instead of scrolling the page. Starting a chart tool while the chart is scrolled away brings the chart back into view.
- Variant D (`?ui=d`): sweeping the pointer over the month flower's petals is smoother. A fast sweep redraws the month once a frame, the stem and unchanged texts are no longer rebuilt on every petal, and the flower's hairlines are drawn in a way the browser can reuse while the petals move. Nothing looks different.
- Variant D (`?ui=d`): the chart's tools work with the keyboard. With the chart focused, Markers opens the selected day's markers on Enter or Space; Cross cells picks a cell with Up and Down and crosses it with Enter or Space (the picked cell is outlined only while you use the keyboard); Coverlines places the line at the selected day with Enter and moves it by 0.05 °C with Up and Down. Screen readers hear the picked cell and the line's height.
- Variant D (`?ui=d`): ease of use and accessibility fixes from the 2026-12-27 audit. Classic view and Sign out ask before throwing away an unsaved day, and a reload or a closed tab lets the browser ask too. A reload keeps you on the scene you were on, and Back no longer walks into old scenes after it. The classic screens under the garden are out of the keyboard's and screen reader's reach. On short windows and at 200 % zoom the day page and the month panel scroll as a whole, so Save and the records stay reachable; on the narrowest phones both day arrows stay beside Open petal. Focus comes back to the right control after Fertile range, Day Info, the chart tools, Save and deleting a map. Phones hide the What's new and Import & export tags (both are in Settings) so the top bar fits. Smaller fixes: the day options' hover hint no longer shows "▶", spoken names start with the word on screen, the top bar comes first for the keyboard, and an empty map name says what is missing. Garden buttons no longer show doubled hover hints ("SettingsSettings"), the language list and the time card close when you Tab away, and on short windows the sticky Save bar covers the fields that scroll under it.
- Variant D (`?ui=d`): smoother and faster. The day page stays fluid (the month compass and swaying stems no longer run hidden behind it), hovering petals and typing on the day page no longer force whole-page style recalculations, the sign-in rings turn without repainting, the chart releases its listeners when you leave it and redraws long histories faster, and the app's modules are fetched in the background while the first screen loads (on slow connections the new look starts up to 2 s sooner). Nothing looks different.
- Variant D (`?ui=d`): text fixes in the garden. The month's record list calls the hand-set mark "Jump control of STM" as the chart and classic do (it said "Peak day"), its fertile row and the garden's backdrop note are translated, the chart's day read-out says "Fertile day" for one day instead of "Fertile days", and cervix values agree with the cervix ("tuhý, nízko, uzavřený"). Ukrainian addresses the user formally in the garden too, the reopen dialog no longer addresses Czech and Slovak users formally, Slovak calls a petal "lupienok" everywhere, and the day page tip names the Slovak "Nasledujúci" button and writes BTT / БТТ. The Back tooltip no longer shows the Esc key.
- The PDF and Excel cycle summary now shows the same numbers as the screen: longest and shortest cycle and the last infertile day by the formula count the earlier cycles from your other maps, a cycle with a missing day is left open as on screen, and a formula below day 1 reads "None" instead of 0 or a negative number.
- PDF: a reading a few minutes past midnight (for example 00:15 against a usual 23:45) is no longer marked as another measurement time; only the coverline the chart shows is drawn, not older stored ones as well. Excel uses the observation card's codes, so influence factors no longer share a letter (Illness, Restless sleep and New thermometer were all "N" in Czech).
- The cycle summary finds the cycle length when a map starts on a later day of a period that began in the previous map.
- Variant D (`?ui=d`): the day page accepts temperatures of 36–43 °C, like the classic editor. Lower values were saved but disappeared after a reload, stopped exports and blocked cloud sync.
- Cloud sync between devices no longer blocks or loses edits. A device without unsynced changes quietly takes another device's newer data and redraws; when two devices saved at the same time, their changes are merged day by day (where both changed the same day, the device saving last keeps its version). Returning to the tab also checks for newer data.
- The backup downloaded before loading the cloud version can be imported back (My Maps import or Import & export in the new look): its maps and days are restored into the account and nothing is deleted.
- Temperatures below 36 °C that the new look once accepted no longer stop the whole account from syncing: each moves into that day's note (for example “35.20 °C”) and a message says so. The original stays on this device as a recovery copy.
- Removed the DEV RESET button under the chart, which deleted the whole account after one confirmation.
- Switching tabs no longer closes a half-written cycle summary, and in the new look a confirmation open at that moment no longer stops later confirmations from opening. A queued save is never sent with another account's session after a different account signs in from another tab.
- Variant D (`?ui=d`): in Dark mode the chart page is dark too: the night wall behind the grid, a white temperature line and labels, lighter crimson and teal marks. Its layout, Light mode and the classic chart are unchanged.
- Variant D (`?ui=d`): Dark mode and Light mode. Dark (the default) is a black painted wall with deep teal and crimson masses, white type and the same loud paint and paper cards, like a game's night menus; light is the same composition on warm paper. A moon/sun tag in the top bar and a row in Settings switch it (on the narrowest phones only Settings), and the sign-in screen follows the choice, remembered on this device. The chart and the classic look are unchanged.
- Variant D (`?ui=d`): polish in both looks. Bigger, calmer type on the month panel, the day page and in dialogs (sentence case instead of tiny letter-spaced capitals); Settings, Import & export and the map dialogs have a big title over the sheet's edge, a darker veil and a cursor stroke that runs past the edge, and their rows come in one after another; the day page's sections do too. The title menu answers a click at once with a short punch. The tip card is compact on phones. The month dial turns very slowly (stops with Pause garden motion). The backdrop has fewer, bolder ornaments: one compass ring, one diagonal.
- Variant D (`?ui=d`): with no maps yet, the title flower no longer vanishes or pops in when you go between the title screen and the empty garden: on the way in it winds down and fades, on the way back it unfurls again.
- Variant D (`?ui=d`): the black ink bars (section headings on the day page and in the chart, the chart toolbar, ink buttons and tags) no longer show pale scratch-like streaks. They are now a deep ink wash: faint dark dry-brush drags and a soft mottle in the ink itself, as on painted game menus.
- Variant D (`?ui=d`): the chart no longer has the pale slanted band (and its thin line) over its right side.
- Variant D (`?ui=d`): a forgotten day can be written from the chart. Any empty day of a cycle opens its day page (Open the petal / Edit Day), and the first cycle of a map has "+ Earlier day" next to its title, which opens the day before the map's first day (30 November for a map that starts in December); Back returns to the chart. A day opened this way is stored only once something is saved into it. The month flower stays one month.
- The first profile setup starts with the name typed when the account was created (both looks); it can still be changed before saving. Variant D (`?ui=d`): on the sign-in screens below 720 px the Classic view switch shows only its flower, so it no longer covers the CYCLE GARDEN title.
- Variant D (`?ui=d`): first-run tips. The first time each scene opens (title screen, garden, month, day, chart) a small paper card explains its controls in up to three short tips (Next tip / Got it, Skip tips). It blocks nothing, never covers an open dialog and keeps off the scene's own controls. Settings hides the tips or shows them again from the start. Seen tips are remembered on this device only, not in the account.
- Variant D (`?ui=d`): the garden draws its own icons in the manner of a game's painted menus instead of generic line icons: solid ink glyphs with sharp tips and blade-like tapers (Back is a wedge arrow, the chevrons are arrowheads, Settings is the astrolabe's compass star, Pause has slanted bars), used in the top bar, Settings, the map menu, the day page, the time picker and the error toast.
- What's new in both looks, ready for the release of the new look: the notes are about Cycle Garden and open with a picture of it (loaded only when the notes open); classic What's new has a "New look" button on the picture and links to the changelog as well as the GitHub release notes. Variant D (`?ui=d`): What's new is a paper sheet in the garden, opened from a tag in the top bar (on the title screen, and in every scene while a new version is unread, marked with a crimson diamond) and from Settings, which also links to the changelog. Reading the notes in one look marks them read in both. The version number stays 0.20.2 until the release.
- The look switch is on every screen: the classic header carries a small "New look" button (only its flower on phones; Home keeps its bigger button in the hero instead), and in the garden "Classic view" stays in the top bar in every scene, not only on the title screen.
- Variant D (`?ui=d`): measurement time and temperature are quicker to enter on the day page. The time is typed straight into its line ("715", "7:15" or "7.15" all give 07:15, read on Enter or when the field is left; anything else is put back); the clock button still opens the hour/minute card, which now has "Now" next to Clear and Done, and on phones the page scrolls so the card opens under the field instead of over the heading. The temperature has − and + keys (0.05 °C; an empty field starts at the last reading before the day), ↑/↓ step by 0.01 °C (Shift: 0.1), the mouse wheel over the focused field by 0.01, and a value is written with two decimals once the field is left ("36,7" → 36.70).
- Variant D (`?ui=d`): a hovered item in lists and menus (drop-downs, time picker, language, day page rows) gets a soft, faded brush stroke instead of a bare ink hairline; the chosen item keeps the full stroke and its hairline.
- Variant D (`?ui=d`): the day page no longer has the "Marked by hand" section; the STM jump control and fertile days are set on the chart (Markers, Fertile range), like the other markers. Saved values are kept.
- The look is switched only by the look-switch buttons: the "New look" checkbox under the classic My Profile and the "Classic view" row in the garden's Settings are gone.
- Variant D (`?ui=d`): the chart's row names (e.g. "Additional symptoms") no longer run off the left edge on desktop, and a name too long for its column in any language ends in an ellipsis.
- Variant D (`?ui=d`): the browser's own drop-down list can no longer open under a painted one (for example Measurement method in New map).
- Variant D (`?ui=d`): petals carry exactly the classic calendar legend and nothing else: menstruation (crimson fill and drop), spotting (dotted outline), fertile (teal hatching), influence factors (amber triangle), sex (teal diamond) and additional symptoms (violet dot), each in its own place along the petal, plus today's ring at the tip. The temperature ring and the peak star are gone from petals (both stay in the chart), recorded petals are paper instead of month-tinted, and the month legend lists the same marks. The petal pinned on the day page matches.
- Variant D (`?ui=d`): a map's flower is one calendar month, and the days walk on past it as in the classic calendar: Previous / Next day (also the arrow keys and the wheel, and Previous / Next on the day page) go past the first or last petal into the neighbouring month and the flower turns to it. Each end of the flower carries a mark for the neighbouring month's nearest day (like the classic calendar's grey days): an ink diamond with an arrowhead and an ink tag that names the day (‹ 30 Nov, 1 Dec ›); on phones, where the tag sits on the edge, the tag alone. A click on it turns the flower there. Changing month folds the flower's petals shut from the top down like a fan and opens the next month's petals from the top down (reduced motion: no fold). The walk ends at today and at the month before the map's first month, which is shown faded with a "Before the map" tag until something is recorded in it (a record there makes it part of the map). The month in the header stays a label.
- Variant D (`?ui=d`): every calendar month has its own colour family (January ice blue, February violet, March primrose, April spring green, May pink, June turquoise, July golden yellow, August orange, September navy, October rust, November grey violet, December gold), the same every year. It never reaches the petals, which keep the data colours. A flower's heart wears the colour of the month its map was founded in, in every scene; the paint round it (the blot behind the heart, the month panel, the map name's brush stroke, labels) wears the colour of the month the app is opened in, so on 24 December everything is painted in December's gold.
- Variant D (`?ui=d`): a map's menu (Rename, Close, Delete) is also reachable from its flower in the garden: an "Edit" bubble appears on the flower when the pointer is on it or it has the keyboard (desktop), and stays on the centred flower on phones. Close is offered for the active map only.
- Sign-in fixes found by testing real accounts on a test database: opening a password reset link that was already used or has expired now says "This link is invalid or expired. Request a new one." and goes to the reset request form, instead of "Check your connection". A password the sign-in service rejects as too short now asks for at least 8 characters and marks the field (both looks).
- Variant D (`?ui=d`): a map can be closed and deleted in the garden. In a month, "Edit" next to the map name (it replaces "Rename") opens the map's menu: Rename map, Close map, Delete map. Closing and deleting are done at once and can be undone from the toast for 10 seconds, as in classic My Maps; both return to the garden line, where a closed map keeps its flower with the Closed tag. The classic look is unchanged.
- Variant D (`?ui=d`): a new user stays in the garden from the first screen. The first profile setup is a paper sheet over the garden's title screen (Name, Consultant name, photo, and a Language field, since the sheet covers the language menu); it closes only by "Save and continue", like the classic setup page. After saving, the garden opens on its line with the "+ New map" flower focused, where the first map is created. The classic look is unchanged. Local development: `?demo=new` opens a fresh, unseeded account in its own storage.
- In-app Feedback is switched off: the Feedback button no longer appears (classic and new look) and `/api/feedback` answers 404. Saved reports stay in the database; `FEEDBACK_ENABLED` in `feature-flags.js` brings it back.
- Variant D (`?ui=d`): sign-in title fixed for the new garden fonts. CYCLE GARDEN is no longer cut off at the top and its letters no longer run into each other (in all four languages), the crimson stroke behind it is the garden's torn dry-brush swathe, and the astrolabe needle stays inside its ring. The display font's overlapping contours are merged, so outlined lettering (sign-in title, garden title words, disabled Save) no longer shows joins inside the letters. The sign-in gerbera is now a simple ink line drawing: 28 outlined petals that never touch and an outlined heart with a small crimson centre, nothing filled and nothing drawn inside (no colours, hatching, drops, rings or scratch lines), and the construction lines behind it stop short of the flower. When Sign in is pressed, the outline fills with the garden's colours petal by petal, following the dial round as it winds, and the flower is in full colour when the garden opens (no extra wait).
- The look switch is a button that wears the look it leads to, on Home and on the sign-in screens of both looks: "New look" (a slanted ink plate on crimson in the garden's lettering) under the classic Home's words, on the public Home and next to the language picker on the classic sign-in; "Classic view" (the classic white pill with the brand flower; only the flower under 480 px) on the garden's title screen and on the garden's sign-in. Pressing it opens the other look in a circle from the button (about 1.1 s; none with reduced motion). The choice is kept on this device, so a look picked before signing in stays after it. The text typed into the sign-in form is kept across the switch. The new-look sign-in no longer stays rendered (invisible) under the app after signing in.
- The switch between the classic and the new look is on Home in both looks: a "New look" switch on the classic Home page and a "Classic view" tag (an icon under 1024 px) on the garden's title screen, next to the language menu. My Profile and Settings keep theirs.
- Variant D (`?ui=d`): signing in opens the garden round the gerbera, which stays in place (about 2.2 s): the sign-in form and title clear away, the astrolabe works like an old rotary phone dial (wound to the stop, then easing back in a few soft steps to one numeral further on, the inner ring turning against it), and while it turns home the garden opens in a circle from the flower, an ink hairline and a fine echo ring on its edge, while the sign-in flower fades into it (on phones it sits exactly on the garden's own flower, so one turns into the other in place; on wider screens it closes softly round its heart as it fades). The sent form stays exactly as it was when the way in starts (e-mail and password dots kept; the pressed Sign in stays lit instead of greying out), and the drifting petals and the password eye no longer jump as it starts. The astrolabe and flower now turn round the flower's centre (before, they swung off-centre). A click or key press speeds it up and it never blocks the garden; with reduced motion it is a short fade. Restored sessions open without it.
- Variant D (`?ui=d`): cloud sync warnings (failed sync, a conflict with another device or tab, too large, rejected) show over the garden as a paper note with Retry sync, Download local backup and Back up and load cloud version; before, the classic status panel sat hidden under the garden. Sign out is its own tag right of Settings (an icon under 1024 px); Settings shows the signed-in email.
- Variant D (`?ui=d`): the browser's Back and Forward buttons and the phone's back gesture walk the garden scene by scene (day → month → garden → title) instead of leaving for the classic Home. Unsaved edits on a day page still ask first.
- Variant D (`?ui=d`): opening a closed map's flower asks "Reopen this map?" first; before, a tap silently reopened it and made it the active map.
- Variant D (`?ui=d`): switching to the classic view (Settings) happens in place, without restarting the app; switching back to the new look works the same way.
- Variant D (`?ui=d`): the garden is Home. Home and My Maps show the garden's title screen and line of maps instead of the classic screens, also right after sign-in and when no map is open yet. Only the first profile setup stays classic.
- Variant D (`?ui=d`): the sign-in screens (sign in, create account, password reset, email verification) are a bold title screen in the garden's look: a giant stacked CYCLE GARDEN title cropped by the top edge on a crimson brush swath with a hairline slash (no subtitle), the garden's gerbera (one petal = one day) blooming inside a turning astrolabe with the Latin motto UNUM PETALUM · UNUS DIES round its rim, the garden's breeze (small petals and wind streaks drifting across), and torn teal and mustard paint on warm paper (the garden's own torn blots); the form is a snow plate on a crimson backing hanging from the title's hairline on wide screens (centred on very tall ones), the astrolabe's needle pointing at it instead of poking into the title, with its title on a crimson swath and the title and submit in the garden's capitals with oversized initials, a slanted submit that stays pressed and lit while signing in, and links that light up with a swath on hover. On phones the flower rises behind the form with its heart in view, where the garden keeps its own flower. A short punchy entrance (letters fly together, the flower spins open, petals unfurl; under 0.7 s) and calm drifting petals; still with reduced motion. Signed-out visitors start on sign-in instead of the classic public home page.
- Variant D (`?ui=d`): rougher, painted surfaces in the manner of a game's painted menus. Paint blots carry a dry-brush body (streaks, thin and doubled-up paint, bristle gaps) and a finer flung spray; the meadow behind every scene is a worn, painted wall (stains, dry drags, ink spatter in the corners); the month panel, the day sheet, every dialog and popover and the chart page are worn paper, and ink buttons and the chart tool bar carry dry-brush streaks; the veil behind a dialog carries grit. In the title menu the words sit on one big torn teal splash, resting words in paper letters with an ink edge and a hard shadow. All textures are our own, generated by `scripts/make-textures.py` and baked into images (no live filters), so animations keep their frame rate.
- Variant D (`?ui=d`): Metaphor-style lettering. Headings, the title menu, map names, sheet titles and chart titles are set in a wide black Didone (Playfair, OFL) as capitals with oversized initials: each word starts with a full capital and the rest are smaller capitals. Body text uses a condensed Noto Serif (OFL). Both faces cover Latin Extended and Cyrillic, so Czech, Slovak and Ukrainian get the same lettering instead of a system fallback, and numbers use full-height figures. The fonts are woff2 subsets (154 KB together), rebuilt by `scripts/build-garden-fonts.py`.
- Variant D (`?ui=d`): one shared underline for every marked word, after Metaphor's menus, combined differently per place: the title menu words sit on a big streaked swathe with a snow line at the baseline (the caption tag, now "your maps" instead of the key-like "enter", hangs below it); the garden's map name gets the same swathe and snow line with spatter at both ends, painted in once the name has landed; day page rows get a slim swathe behind the label with the ▶ and the row's own hairline lit in ink to the row's end (pointer over a row lights the hairline only); drop-down options get the swathe with the snow line for the chosen value and an ink hairline drawn in under the option under the pointer or arrow keys; the weekday and Open petal get a compact swathe with spatter and no hairline. Fixed: the hairline no longer slides an ink segment through the word while it draws in, no longer cuts the swathe's frayed lower edge or sits under the paint on bare paper, a map name that is left before its swathe has painted no longer lights up while leaving, and a freshly inserted swathe always draws in instead of popping on. Motion is transform and opacity only, reduced motion and the motion pause only fade.
- Variant D (`?ui=d`): the underline also marks choices and the cursor in the dialogs and windows, by one rule: in a list of values the chosen one sits on the teal swathe and the pointer or keyboard cursor only draws the ink hairline in (drop-downs, the language menu – now a short list instead of four chips with an inked slab –, and the hour/minute columns of both time pickers, which drop their skewed ink slab); in a menu of actions the item under the pointer or keyboard focus gets the swathe (Settings is now a menu of words on hairlines with the crimson swathe in snow, arrow keys walk it and the language list; the chart's tool dock gets a crimson swathe instead of a pink slab). Buttons (Save, Close, Cancel, export formats) stay buttons. The swathes behind drop-down options and day page rows are taller so the words sit inside the paint, small swathes get the dry-brush streaks too, and the swathe draws in faster (180 ms). Fixed: the time picker in New map and Map settings opened with the chosen time in the top row instead of the middle.
- Variant D (`?ui=d`): the temperature chart shows one whole cycle, from its first day to the day before the next start, so a temperature shift is never split across two months. "Graph" in a month opens the cycle that fills most of that month; ‹ Cycle 4 · Cycle 6 › under the title (or Page Up / Page Down on the chart) step between cycles, and Back returns to the month that cycle fills most. Days recorded before the first cycle start have their own chart.
- Variant D (`?ui=d`): fewer leftovers and repeats. The new-map plus and the map names on the garden line no longer show through next to an open month flower; the garden's background note reads "Garden · of maps" instead of the stale flower count; the day page names its date once in the heading: the flower on the left names a day only while you hover another petal, and the breadcrumb ends with the weekday and day ("Tuesday 22") instead of repeating the month.
- Variant D (`?ui=d`): import and export in the garden. A quiet share icon (tray with an arrow up) next to the language menu (garden scene only) and a new "Import & export" row in Settings open a paper sheet: export the shown map as PDF, Excel or JSON (each imports back), or import a map from such a file. The import adds a new map, keeps the shown one and offers "Open map" in the toast. My Maps and the garden share the same export and import code.
- Variant D (`?ui=d`): the day page offers the same options, in the same words, as the classic Edit Day: bleeding is chosen by Period intensity (Heavy, Moderate, Light, Spotting) with Clots beside it; mucus asks "Slippery when wiping?" and "Presence of discharge?"; the measurement time shows the shift against the usual time; "Marked by hand" holds Jump control of STM and the fertile day (BBT, mucus and cervix markers stay on the chart); Sex and Additional symptoms sit under Other. The chart's day read-out lists everything recorded for the day (clots, slippery, discharge, cervix height and openness, other colour, jump control, additional symptoms).
- Variant D (`?ui=d`): the garden line shows your maps instead of calendar months, oldest first, each flower drawing one month of its map (the active map: this month; others: the month of their last record) with the map's name, its record months and recorded days. A painted plus at the end of the line creates a new map (same name and map settings as Create map). An opened map steps through its months with ‹ › beside the month name, and its name with Rename sits at the top of the month panel. Opening another map's flower makes it the active map, as My maps does. The day page can now walk back into any earlier month.
- Variant D (`?ui=d`): on a wide desktop the day page shows the whole month's flower in the empty space on the left, turned so the open day's petal points at the pinned card. Clicking (or Enter on) another petal opens that day and the flower turns to it; hovering a petal lifts it and names the day under the flower. Unsaved edits still ask first. Hidden on phones and where the left side is too narrow.
- Variant D (`?ui=d`): smoother motion. The paper grain no longer uses a blend mode, the background paint blots bake their torn edge into the shape instead of a live SVG filter and no longer "breathe", the swaying meadow holds still behind an open day or chart, the undimmed month flower drops its leftover blur filter, and hovering a day redraws only the petals that changed. Idle scenes now run at a steady 60 fps and transitions at 42–59 fps in a software-rendered headless browser (before: 16–31 fps).
- Variant D (`?ui=d`): polish pass, round 2: letters on slanted slabs (time picker, drop-down, toast Undo) stand upright; the time picker's columns fade into the paper; sheet titles stand on a hairline; the My Profile photo frame keeps the garden hover; title brush tails end under the last letter; small brushes drop the bristle streaks; the temperature field shows a light teal focus bar; Ukrainian headings keep their weight with a bold Cyrillic serif fallback; open neighbour flowers behind a month fade like buds; month tags sit on the name's brush; the chart's label column and dock fit narrow phones (tool icons only where names don't fit).
- Variant D (`?ui=d`): polish pass over the whole garden, no colour changes: brush strokes behind words (weekday, Open petal, month name, title menu, Save) are one crisp stroke with a dry tail instead of a smear with stray flicks and white streaks; tag capitals are centred; the title menu no longer runs across the flower's heart and its tags no longer cover the next word; month names on the garden line are never cut at the screen edge; the month panel edge tears like paper and its legend is larger; the day page's Save reads clearly in both states, the drop-down's chosen slab stays inside the list, confirmations no longer print "null", phone toasts no longer cover Save; the chart's phone dock takes two rows and its top veil is opaque; long breadcrumbs end with an ellipsis instead of being cut.
- Variant D (`?ui=d`): marked days in the Fertile range calendar are the garden's fertile green, like the fertile marks on the chart, instead of pink.
- One mouse-wheel notch moves the time picker by exactly one value (hour or minute step), in Map settings, the profile and the garden day page; trackpads step once per short swipe.
- Variant D (`?ui=d`): every drop-down in the garden (day page, map settings, cycle summary, chart editors) opens a painted paper list instead of the system one, with full keyboard support; the time picker in Map settings floats as a paper card with an ink slab for the chosen time instead of being cut off; Day Info and the cycle summary editor read like the day page (ink section bars, ruled results); scrolling sheets get a thin ink scrollbar.
- Variant D (`?ui=d`): opening a day no longer tears the petal off the flower and flies it across; the day page slides its card in, lays the petal on it, tapes it down and drops the day-number tag below. Leaving the day reverses it gently in one beat with the form sheet: the tag lifts, the tapes peel off, the petal rises and the card slides away.
- Variant D (`?ui=d`): the "Save profile" button keeps the garden hover (ink with a crimson shadow) instead of the classic rust fill.
- Garden: a day opened from the month chart ("Edit day") returns to the chart on Back.
- Variant D (`?ui=d`): every dialog over the garden closes with its button, Esc and a click outside: Esc no longer gets taken by the garden while a classic editor (map settings, day info, cycle summary) is open, a click on the veil closes them, and the "Clear day" confirmation cancels on an outside click.
- Variant D (`?ui=d`): garden dialogs keep their paper even where the page root lacks the new-look class (the Settings sheet was see-through in the demo).
- Variant D (`?ui=d`): chart editors fixed: the fertile-range calendar shows one number per day, Markers choices are readable ink tags, phone sheets keep square paper corners, "Clear range" reads as a link; the chart heading no longer overlaps the selected day between 820 and 1180 px; Back and Settings show their words again (only the narrowest phones fall back to the icons).
- Variant D (`?ui=d`): the month chart is active again ("Graph ›" in a month is its only entry). Every dialog over the garden now shares one paper-sheet look (confirmations, Settings, My Profile, toasts, the time picker and the classic chart editors: fertile range, day info, cycle summary, map settings, profile photo); the chart page and its tool dock follow the garden palette; leftover styles and code from earlier designs are removed. The classic app is unchanged.
- Variant D (`?ui=d`): the language menu labels read EN, UA, CZ, SK.
- Variant D (`?ui=d`): PROFILE in the title menu opens My Profile (name, consultant, photo) as a garden-styled modal, saved like in the classic app; Settings keeps the motion pause and "Classic view".
- Variant D (`?ui=d`): the title menu shows PROFILE instead of GRAPH; it opens, like Settings, a sheet with the garden-motion pause and "Classic view". At the top right only a language menu and Settings (the former Account) remain; Today and pause are gone (Today stays in the title menu and on the T key). A map's chart will be reached only through "Graph ›" in its month. The "personal record, no medical advice" note under the title menu is gone too.
- Variant D (`?ui=d`): the black diagonal stroke that crossed the big day number in a month when you moved to another day is gone.
- Variant D (`?ui=d`): the huge outlined background headline (GARDEN, the month name, the day's date) is gone from every scene, and so is the ink line with the day number that popped out of a hovered petal in a month.

- Variant D (`?ui=d`): the mouse wheel runs the other way: wheel up steps to the next month or day, wheel down to the previous one.
- Variant D (`?ui=d`): the temperature chart is unfinished, so GRAPH in the title menu and "Graph ›" in a month are shown but inactive ("Coming soon"). The ink focus ring around the chosen month flower and the chosen petal is gone; the centred flower and the lifted petal show the choice.
- Variant D (`?ui=d`): replaced by the "Spring Breeze" cycle garden, ported 1:1 from the copilot-try prototype: title menu, diagonal garden line of month gerberas, plucked month with the day panel, the petal flight and the day page with all observations, Save/Clear/Undo. It reads and writes the active map through the classic save path; classic stays the default. It now runs on phones too and has the month's temperature chart as a scene (GRAPH in the title menu, "Graph ›" in a month); the KEY legend card and the visible keyboard-hint chips are gone (the shortcuts still work); the measurement time uses a painted hour/minute picker; the account menu switches the language; screen-reader labels and dates follow the language; long words shrink to fit narrow screens. The old v3 Variant D (painted sign-in, shell, scenes) is removed: signed-out visitors of the new look see the normal sign-in.
- Variant D (`?ui=d`): a changed day row is saved when you leave the day sheet with Back, Done, the browser history or a key (Esc still discards it); leaving the coverline tool without a change no longer writes the map.
- Look switch: My Profile offers "New look" (cs "Nový vzhled"), and the new look's account menu has "Classic look" (cs "Klasický vzhled") to go back. Leaving the new look reloads the page once so none of its markup stays behind classic; the choice is kept on this device.
- Variant D (`?ui=d`): back to the approved v3 design, ported faithfully. The painted sign-in flies its gerbera into the diagonal garden while the stem grows; the garden scrolls by wheel or drag; a month zooms into the half flower (wheel and hover pick a day); a petal tears off into a parchment day sheet with editable rows. Motion runs at the approved 0.5 tempo. The v4 "meadow" is removed.
- Variant D (`?ui=d`): the focused garden month stands in two thin halo rings with a tick scale; the month names above the flowers are larger and set clear of the petals; the next month is a proper gerbera bud (petal tips in a scaled green cup) whose name shows on hover, and the mouse wheel moves the garden exactly one month per notch or gesture.
- Variant D (`?ui=d`): the chart is its own month page after the v3 design (paper, ink rings on a 0.05 °C grid, cycle separators, the full observation ledger, cycle summary, map info) with every classic tool: coverlines, markers, cross cells, fertile range, zoom, edit day, save. The classic chart is unchanged.
- Variant D (`?ui=d`): a painted sign-in (watercolour ground, one lavender gerbera, underline inputs, ink brush button). After signing in, the gerbera flies to this month's place in the garden while its stem grows. Classic sign-in is unchanged.
- Variant D (`?ui=d`) with real sign-in: the Variant D chunk now loads only after the signed-in account's storage is chosen (before, the store was built from an empty anonymous namespace, so a fresh sign-in opened Profile setup instead of the account's garden or the first-run bud). Signed-out visitors land on the painted sign-in instead of the classic welcome page, and the session check shows no unstyled text.
- Variant D (`?ui=d`): the v3 flower look in the garden and the flower scene: notched ray petals that fade from a pale base to a deeper tip, a pale back row, a dark disc with yellow and pink florets, thin edges in the petal's own hue.
- Variant D (`?ui=d`): a shared motion clock for scene transitions (`garden/motion-core.js`): the approved 0.5 tempo, and a click during a transition speeds up the rest of it.
- Variant D (`?ui=d`): the day petal is calmer (four key rows, the rest under "More records"), the garden and the flower share one layered flower heart, and the month-end bud is a closed bud again.
- Variant D (`?ui=d`): the flower tug, the zoom into the month and the petal peel were reworked after the reference motion study (snap-back yank, bar wipe, hairline rings, 20 ms staggered entrances).

### Added

- Variant D day scene (Phase D): the day is written and edited in place. Each row (temperature with measurement time and influence factors, bleeding, mucus, cervix, sex, your mark, note) opens into segmented choices; the temperature is typed digit by digit on the 0,05 °C grid. Saving uses the classic editor's save path and shows an ink-blot "Uloženo" stamp; Esc closes an open row, then leaves the scene.
- Variant D day scene now looks like the design: the day lies on one long, narrow rose ray petal (soft shadow, veins, the day's drops, mark and temperature cues), the date with a brush stroke on its left, the rows on the right, the neighbouring days as two small petals, a teal "Upravit den" button and the month as a small flower for the way back.
- Variant D petals share one lancet outline (`garden/ray-petal.js`): narrow at the base, widest at about three fifths of the length, a softly pointed tip. It shapes the big day petal (two-tone, lighter in the middle), the day petals of the flower and the garden heads, and the inner rays of the flower heart, which also gets a ring of tiny short florets.
- Variant D (Fantazie) groundwork for desktop, hidden behind `?ui=d` (`?ui=classic` switches back; the choice is remembered on this device only). It brings its own colours, self-hosted fonts and page ground in a separate download, so the classic app is unchanged and loads nothing extra.
- Variant D desktop frame: a title band with the scene's word, the map name and a cycle/day status chip. Top right, `Zahrada · Graf` switch between the garden and the chart, and the account button opens Mapy · Záloha (the map's PDF/XLSX/JSON export) · Profil · Odhlásit.
- My Profile has a Variant D preview switch (desktop only, this device only); in Variant D the profile also holds the language and sign-out.
- Variant D scenes on one stage, each part of the address so Back walks them: the garden of the map's months (the start view, with "Zapsat dnes"), one month's flower of day petals (`view=flower&month=…`), the day as its own detached petal (`view=day&day=…`) and the chart. Petals show only what was recorded (bleeding with drops, your own mark with a ring and hatching, a temperature dot, the cycle-start bar); today is underlined, days still to come are dashed. Opening a day flies its petal out; Esc or Backspace goes one scene up. Without a map, the garden shows one bud that starts the usual Create map. The garden and flower are simple placeholders until their artwork arrives.
- Variant D flower scene: the month is half a flower in the bottom-left corner, its days as petals fanned along an arc (day number, cycle day, temperature, bleeding drops, a mucus symbol, your own mark; days still to come dashed, today ringed). The wheel, a drag, hover and the arrow keys slide the petals with a spring; the selected petal grows over a painted brush stroke, with its date, weekday, cycle day and recorded facts in large type beside it. Sliding past either end opens the neighbour month.
<!-- Phase C: garden scene -->
- Variant D garden scene: one ink rod rises from the bottom-left corner and every month of the map is a gerbera whose stem coils around it (over and under), its days as petals coloured only from what was recorded (bleeding by intensity, your own mark, recorded, not recorded, still to come). Heads grow toward this month, the next month waits as a bud, cycle starts are notches with "C6" on the rod. Wheel or drag slides the months along the rod and settles on a whole month; hovering or focusing a month lifts it, paints the brush underlay and shows "prosinec 2026 · cyklus 6–7" with its recorded counts and "Otevřít květ". The rod draws in, stems coil and heads open once per visit; reduced motion skips it. Long maps keep only the months on screen drawn.

## 0.20.2 — 2026-12-14

### Changed

- Marking a feedback report as resolved deletes its screenshots; the text stays and a short note replaces each image. Before resolving, support sees a warning when the report has screenshots.
- A feedback report holds up to 10 screenshots; text replies are always possible. One account can have up to 50 open reports at a time.
- The feedback inbox loads a short overview and opens each report on demand, so large inboxes and long reports keep loading.
- Day counts in the cycle summary use correct plural forms (1 den, 3 dny, 5 dní).
- Cervix openness, feedback report status and the BBT abbreviation (BTT / БТТ) read correctly in Czech, Slovak and Ukrainian; Czech and Slovak texts address the user informally throughout, Ukrainian formally; Slovak uses "ťahavý" and "ťuknutím".
- Storage and sync error messages are translated.

### Fixed

- A background cloud check that overlapped your own save no longer reports "Maps changed on another device" and blocks editing. Changes from another tab now show the "changed in another tab" message.
- The time-adjusted temperature is correct when the usual time and the measurement are on opposite sides of midnight (for example 23:45 and 00:15).
- The JSON backup file name uses the local date, not the UTC date.
- Expired shared map links are also deleted from the server when anyone opens one.
- An open dialog or panel no longer leaves an undimmed strip along the right edge of the screen in browsers with classic scrollbars.

## 0.20.1 — 2026-11-24

### Added

- Password fields on the sign-in, sign-up and reset screens have an eye button that shows or hides the password.
- Cycle Tracker can be installed on a phone: Chrome on Android offers **Install app**, and it opens from its own gerbera icon in a window without the browser bar (Safari on iPhone uses the same icon for **Add to Home Screen**). The browser tab shows the gerbera too, instead of a generic icon. An internet connection is still needed to sign in and sync.

### Changed

- The PDF observation card now follows the printed self-observation chart: in Czech, Slovak and English its labels are translated in place with the chart's own bold headings, grouped mucus rows, legends and footer boxes; in Ukrainian the chart's own labels stay as printed.
- Entries are written onto the card like the chart's filled-in sample: in one blue pen color, with the month in words, dates as day.month, crosses for present observations and the legend's letters for coded ones (influence factors, sensation, color, cervix). A reading taken more than 30 minutes from the usual time is marked V and its time is written up the day's column; fertile days are circled in the Fertile days row instead of shading the chart, and the map's measurement method is highlighted among the printed options.

### Fixed

- The calendar month swipe is smooth again: the sliding grid moves through one Web Animation instead of rewriting a stylesheet rule (which restyled the whole page) on every frame, and changing the month redraws only the calendar instead of the whole map, so the slide no longer stalls halfway. The month arrows benefit too.
- On phones, the calendar's dots for influence factors, sex and symptoms sit in their own strip below the day number instead of touching it.
- On narrow phones, a day without a temperature shows "No temperature" as a quiet label that fits next to the date instead of running past the edge of the card.
- The export menu on a map card opens next to its button again instead of in the top-left corner of the screen.

### Design

- On a map card, the export button is pale coral with a coral icon and the ⋯ button a neutral warm fill, so the two stand apart from the white card and from each other.

## 0.20.0 — 2026-11-21

### Touch and motion

- Every tappable card, chip and button now answers a press at once with the same small scale; hover effects only apply on devices that can hover, so nothing stays highlighted after a tap on a phone.
- Small targets (calendar days, the language picker, the "What's new" link) have a larger invisible touch area, and taps no longer wait for a possible double-tap zoom.
- On phones a sheet now rises on a spring and can be grabbed while it is still moving; the dimmed background follows the sheet as it is dragged, rises or is dismissed. On wide screens an editor opened from a button grows out of that button.
- On phones the Calendar and Graph panels slide in from the side of their tab. The zoom buttons move on a spring, so quick repeated taps flow into each other. Pinching past the zoom limit resists and springs back on release. A coverline you drag keeps the offset from where you grabbed it instead of jumping under the finger.
- Moving between Home, Active Map, Maps and Profile slides the new screen in from the side its tab is on (forward or back); the tab bar stays put. Short messages can be pushed away with a finger and stay while touched. The export menu and the language picker grow out of their button, and the time picker settles when scrolling actually ends.
- Layout breakpoints now come from one small set (phone up to 560 px, mid 561–900 px, wide above), so the profile editor stacks its photo above the form on tablets up to 900 px and the home page uses its wider spacing from 561 px. The two catch-up stylesheets (`mobile-refresh.css`, `feedback-improvements.css`) are merged into `mobile.css` and `components.css`.
- With reduced motion, dialogs and sheets cross-fade briefly instead of appearing abruptly. With reduced transparency or higher contrast the frosted tab bar becomes solid on every screen size (high contrast adds a firm top line), and its edge is otherwise a faint hairline over the content.
- Fertile range: tapping a single day on a phone marks it reliably; the click a browser sends after the tap can no longer toggle the day a second time.
- Marker mode now has a Cancel button next to Done, on phones and on wide screens; on a phone it returns to the Tools list like the other tools.
- Header language picker on wide screens: the flag now sits level with the rest of the header row instead of being pushed down and to the left, and its menu shows all four flags above the page instead of being cut off by the first section.
- Sheets and the calendar swipe share one spring animator; dragging a coverline or marking fertile days no longer relies on a timer to ignore the click that follows.

### Design

- New look across the app: white cards on a warm off-white background, one coral accent, solid coral primary buttons with white labels, a sunken segmented switch, soft borderless calendar tiles with the selected day filled in coral and today marked in coral, and a white bottom tab bar on phones. Observation colors in the calendar and chart are unchanged.
- The app header is a soft blush band with a small flower mark and, on wide screens, a thin botanical sprig in its corner; the map title on phones shares the same band. Long profile names now shorten with an ellipsis instead of running into the account text.
- The Main Menu is now a home page: a hand-drawn gerbera meadow under a blush sky that introduces the app, three short examples of what it does, and "Coming soon" signs for who makes it, why it exists, a step-by-step guide and courses. Signed-out visitors see the same page before signing in, with Sign in and Create account; the menu tab is renamed Home. The flowers sway gently and stay still with reduced motion.
- Tabs now run Home, Active Map, Maps, Profile, and phones show the Home tab in the bottom bar.
- The welcome page and the sign-in card use the same flag language picker as the app.
- The garden look reaches the rest of the app: a pale meadow-green page background, screen, dialog and month titles in the rounded Rubik face, a small sprig above each screen title and a gerbera when a map list is empty. The calendar, chart and observation colors on the active map are unchanged.
- The Tools and Edit Day sheets now match: one grouped list on a soft green block with dividers, and every icon chip a pale tint of its own color with the icon in the deeper hue. The Tools close button is a drawn icon.
- On wide screens, Edit Day leads the map's Actions list as a coral row, so the main action is easy to find.

### Changed

- Switching between Profile, My Maps and Active Map cross-fades briefly while the tab bar stays in place; browsers without View Transitions, and anyone with reduced motion turned on, just see the new screen at once.
- Deleting a map no longer asks "Are you sure?" first: it is deleted at once and a message offers Undo for 10 seconds, which brings the map back with its observations, its place in the list and, if it was open, its active state.
- Text sizes now follow the browser's text-size setting instead of fixed pixels, so larger text in the browser makes the whole app larger; calendar day numbers grow only as far as their cell allows.
- Small labels are plain 13 px sentence-case text instead of tracked capitals, and the screen-name labels above the headings (Main menu, My maps, Profile, Create map) are gone because the tab and the heading already say it.
- On phones the Tools menu, the day editors (Edit Day, Temperature, Bleeding, Mucus, Cervix, Markers, Fertile range, Other, Day info), Map info, What's new and the profile photo menu are bottom sheets (dialogs with text fields or a full-screen form keep their layout): they rise from the bottom edge with a grabber, leave the same way, and can be dragged down by the grabber or the title, with a spring back when the pull is short and resistance when pulled up; switching between editors replaces the sheet instead of showing two at once.
- Swiping the calendar on a phone now moves the month with your finger: the grid follows the drag, a flick carries it on, the next month slides in from the side you swiped toward, and you can grab it again mid-motion; a short slow drag springs back, and with reduced motion the month simply switches.
- The app header is one quiet bar: a cycle mark beside the name, the account line, What's new and language on the right, and plain text tabs underlined in coral for the current screen; the separate account row, the tracked-caps label and the pill navigation are gone.
- Fertile range has its own range icon instead of the marker flag, and each chart tool has its own soft pastel color, in the phone Tools menu and on the desktop tool buttons: green fertile range, red coverlines, blue markers and amber crossed cells.
- Primary actions (Day record, Create map, Open map, Save, time picker Done, active tools) use one flat pastel coral with dark labels instead of a pale gradient; a stronger coral marks thin details such as links, focus rings, the selected day and the current screen.
- Secondary buttons (Map info, Summary, Import map, export, more actions) share one plain style; cards, menu cards and the navigation are flat without gradients, glass blur or decorative stripes; action icons in the map sidebar are neutral, and observation icons keep a light tint of their data color.
- Every screen uses one flat warm background and plain cards: the decorative background blobs, glass blur and gradients are gone; the selected day, the active map card and the Map info Edit button follow the coral accent, chart tools are plain until active, and Delete map is marked by a red label instead of a pink gradient.
- The temperature chart sits on the same neutral surface as the rest of the app, with ink grid lines and a coral day selection; observation colors in the chart stay as before and now come from one shared palette.
- All interface colors come from one set of design tokens, so borders, quiet labels, links, error messages, dialog backdrops and status notes look the same on every screen.
- Inter is now served from the app itself instead of Google Fonts, so no request leaves for a third party and the font weights match what the design asks for.
- On the phone graph the plot leaves room for the navigation and the "Show observations" toggle.
- Cycle-day badges no longer overlap the date on 320 px screens; the Day info toggle is a 44 px target with a chevron.

### Accessibility

- Calendar days are real buttons: reachable with Tab and the arrow keys, announced with the date in words, the cycle day and every recorded observation (color is no longer the only signal), and the selected day is marked.
- Observation editors announce themselves as dialogs, keep keyboard focus inside, close with Escape and return focus to where you were; the page behind them is inert.
- Temperature, influence factor, measurement time, marker and symptom fields have labels; the month arrows are named "Previous month" and "Next month".
- Active navigation label, map status pills and chart day numbers now meet the 4.5:1 text contrast; the focus ring is the coral accent everywhere; text is never smaller than 11 px.

### Fixed

- On phones, page content no longer draws over the bottom tab bar.
- On wide screens, the language menu opens under its own button instead of stretching across the whole header.
- Save, Open map and other primary buttons no longer keep pulsing forever after the first click.
- With reduced motion turned on, dialogs simply fade in without scaling, cards no longer lift on hover, and no animation plays; with increased contrast turned on, borders and secondary text are darker.
- After swiping the calendar to another month, the first tap on the month arrows works again instead of being ignored; keyboard clicks are never swallowed.
- An editor closed with the browser's Back button no longer leaves a stale opener behind: the next editor grows from, and returns focus to, the button that actually opened it.
- Undoing a map deletion from another screen restores the map without pulling you back to My Maps.
- Quick screen changes keep their slide direction, and reopening the export menu during its closing animation no longer leaves two menus with the same id.

## 0.19.1 — 2026-11-15

### Fixed

- On phones the app opens on the active map when it is launched with a restored Main Menu or My Maps address, not only after a reload.

### Changed

- The optional goal setting was removed from map settings. Goals stored in older maps and backups are ignored on load and dropped when they are next saved.
- The map's details button, card and dialog are now called Map info instead of Profile.
- My Maps cards are simpler: name, dates and last activity, with Export, a ⋯ menu (Edit name, Copy, Delete) and Open. The settings summary, record counts and the unavailable Share button were removed from the card.
- The sex dot in the calendar is dark teal, so it is no longer mistaken for the red menstruation color.

## 0.19.0 — 2026-11-15

### Fixed

- PDF, Excel and CSV exports now mark fertile days from an older map's fertile range, matching the calendar and chart.
- Only the latest cloud recovery copy is kept, and copies left by older versions are removed when the account opens, so browser storage no longer fills up.
- Saved maps on this device that no longer pass validation no longer block sign-in; what can be kept is synced and the original is kept as a recovery copy.
- Maps the cloud rejects as invalid now show a clear message instead of retrying silently.
- The feedback inbox loads screenshots only when a report is opened, so large inboxes keep loading.
- Map import errors (unsupported file, missing import data, invalid Excel file) are now shown in the app language instead of always in Czech.

### Changed

- Numbered feedback pins are shown only to administrators listed in the new `FEEDBACK_PIN_EMAILS` server setting.
- Shared map links are limited to 20 active links per account (requires migration `004-shared-map-owner.sql`).

## 0.18.0 — 2026-11-12

### Added

- Copy a map from My Maps. The copy opens as a separate map and the original stays unchanged.
- Filter My Maps to show all maps, your own, shared with you, open or closed, alongside the year and month filters. Each map card lists its measurement settings.
- Switch to the previous or next day directly in Edit Day, which shows the selected date and cycle day.
- Calendar days show small dots for recorded influence factors, sex and additional symptoms, explained in the legend.
- Mark or unmark fertile days by dragging across the calendar. Every day between the start and end of the drag changes together.

### Changed

- My Profile holds only your name, consultant and photo. Usual measurement time, method, goal and age are set for each map when you create it, suggested from your newest map, and can be changed with Edit in the map's profile details on desktop and mobile. Changing your profile no longer changes existing maps.
- Imported maps show who shared them and keep the author's measurement settings, which cannot be edited.
- Markers stay on like Cross cells: tap any number of days to add or change their markers, then choose Done.
- Cervix height uses a vertical line with the height dash and openness symbol, without the scale ticks.
- Day editors, Day Info and My Maps show dates in words for the selected language, for example "19. listopadu 2026 (DC 29)".
- The mobile graph scrolls to the selected day when it opens, or when a day outside the current view was picked in the calendar.

### Fixed

- Keep the mobile layout when a phone is turned to landscape instead of switching to the desktop layout.
- Keep the temperature line solid between consecutive days when the clocks change. Only days without a measurement are bridged with a dashed line.
- Unmarking a fertile day that holds no other record removes it, so the map and chart no longer stay extended to that day. Saving fertile days also clears such leftover empty days from earlier versions.
- Days after the last record show their cycle day in Edit Day instead of "CD -".
- The map preview in My Maps uses singular English words, such as "1 note".

### Deployment

- No database migration. After deploying, reload the app on every device so an older open version cannot write profile values back into map settings.

## 0.17.1 — 2026-11-10

- Open the active map’s calendar on mobile startup and when returning to the map from another screen. Direct links and restored day editors still open their requested views.

## 0.17.0 — 2026-11-10

- On mobile, swipe to change months and use the compact three-item navigation. Canceling a chart tool returns to Tools on the original calendar or chart.
- The calendar uses a pastel fill for menstruation and an inset outline for spotting. Fertile-day markings remain visible when they overlap.
- Cervix height and openness share one observation row. Firmness uses localized letter buttons.
- The down-arrow marker displays as ↓1, including on older maps. The Ukrainian temperature-rise label has been updated.
- Flags identify the four languages in the language picker.
- Map sharing is temporarily unavailable. Existing map files can still be imported.

## 0.16.0 — 2026-11-03

### Added

- Share a read-only copy of a map's observations with a link that expires after seven days.
- Expand the selected day's observations above the mobile editing controls.
- Add up-arrow and down-arrow observation markers.

### Changed

- Open the active map after sign-in and show the calendar first on mobile. New profiles start in My Maps, and the main menu remains accessible from navigation.
- Use icons for map sharing and export, highlight Import map, and keep Excel and JSON export options visible and disabled.
- Use selectable tiles in the Other dialog, show the notes field when Other is selected, and distribute mucus choices evenly across each row.
- Show numbered feedback pins only to the designated support administrator.

### Fixed

- Plot the adjusted temperature in blue on PDF observation cards.
- Select a day when opening a new map so recording can start immediately.

### Deployment

- Apply `003-shared-maps.sql` before using share links.

## 0.15.0 — 2026-10-25

### Fixed

- Prevent Excel from requiring file recovery when opening exported workbooks: declare the embedded JSON backup's package content type and include the workbook view referenced by worksheet views.
- Keep temperature values readable in Excel, show chart axis labels and preserve borders around merged summary cells.

### Added

- Export a 43-day A4 observation card based on the supplied reference, with a temperature chart, observations and cycle summaries. Excel includes native temperature charts and a complete data sheet.
- Import original PDF and Excel exports using their embedded map backup, preserving notes, profile snapshots, manual annotations and cycle summaries. JSON backup behavior is unchanged.

### Changed

- PDF and Excel labels, observation values and worksheet names follow the application's selected language (English, Czech, Slovak or Ukrainian).

### Validation and compatibility

- Pass 178 automated tests, JavaScript syntax checks and the production build.
- Open exports directly in desktop Excel in all four supported languages, verify the native chart and numeric measurements, and inspect the printed Czech observation card.
- Include a synthetic single-cycle, 32-day map for import and export testing.
- No database migration is required. JSON backup format remains unchanged. PDF and Excel import restores original embedded export data; external forms, scans and worksheet edits are not imported.

## 0.14.1 — 2026-10-25

### Fixed

- Restore cloud loading, saving and feedback requests in Vercel previews protected by Vercel Authentication. Same-origin API requests now retain the hosting provider's access cookie while account authorization still requires a verified JWT.

### Changed

- Separate UI rendering, event handling, validation and authenticated transport into focused modules.
- Replace JavaScript inline-style updates with CSS classes and shared layout helpers.
- Centralize form limits, observation labels, image processing and browser download utilities.
- Separate HTTP contracts and state validation from server handlers and feedback persistence.
- Split Excel workbook, ZIP archive and PDF document assembly into dedicated modules while preserving existing export output.
- Improve names and remove duplicated logic without introducing new application features.

### Validation and compatibility

- Pass 171 automated tests, JavaScript syntax checks and the production build.
- Verify email sign-in, cloud writes, page reload, sign-out, sign-in again and test feedback submission in an isolated develop preview.
- Confirm the synthetic map entry directly in the preview database. Earlier differential fixtures preserve XLSX/PDF bytes and feedback rendering behavior.
- No database migration is required for this release. Existing maps, observations and export formats remain compatible.

## 0.14.0 — 2026-10-21

### Fixed

- Show the map's localized year and month range above mobile observations, with a Date heading and smaller day numbers.
- Rename maps through an accessible in-app dialog instead of a browser prompt.
- Remove the duplicate mobile day summary and display the selected temperature's influence factor beneath the measurement.
- Accept recorded temperatures up to 43 °C while keeping the chart scale fixed; label out-of-scale readings at the boundary without drawing misleading connecting lines.
- Highlight spotting with a red gradient in the calendar, including manually marked fertile days.
- Use the requested Ukrainian travel-factor label, Дорога.
- Dismiss the rename dialog when navigating away and keep higher readings inside the existing PDF chart bounds.
- Open Create Map above the page that launched it, keeping Main Menu or My Maps visible behind the dialog.
- Dismiss the map creation dialog when navigating away, so returning to My Maps shows the saved maps without forcing map creation.
- Keep unrecorded calendar days between observations visible in charts and cycle-day numbering.
- Keep export choices above map cards and inside the viewport on desktop and phones.
- Preserve Cross cells icons during chart state updates and center the original action drawings inside their badges.
- Distinguish explicit None / No color observations from unrecorded values in day details.

### Changed

- Use matching icon scales for mucus and cervix choices in editors and saved map cells, with consistent checkboxes for binary observations.
- Apply the Soft duotone icon style to observation scales, row labels, navigation, menu cards, actions and chart tools.
- Offer a native Excel workbook alongside PDF and JSON map exports.
- Record period intensity using matching drop symbols in the editor and map; use checkboxes for clots and intercourse.
- Support a custom influence factor, restore map row icons, and hide cervix and additional-symptom groups until recorded in the map.
- Refine Ukrainian measurement, period, mucus and cervix labels from feedback.
- Update menu guidance for creating maps in My Maps and use Present consistently for recorded discharge.

### Development

- Add an opt-in localhost development mode without sign-in, with isolated browser storage and no cloud access. Production builds always require authentication.

### Validation and compatibility

- Pass 156 automated tests, JavaScript syntax checks, and the production build.
- Verify mobile observations, rename persistence, and out-of-scale temperatures in the browser.
- No database migration is required. Deploy the frontend and API handlers together so higher temperature values use the same validation on the client and server.

## 0.13.0 — 2026-10-17

### Changed

- Preserve cleared observation choices as unrecorded when saving and reopening daily editors.
- Show administrator feedback resolution controls beside the report status.

- Make phone navigation a four-item glass dock; create maps with the plus button and a dialog in My Maps.
- Replace the profile photo panel with a clickable photo that opens photo actions.
- Start mobile charts with readable day widths, offer an expanded view, and open chart tools in a dialog.
- Expand phone observations into a separate table below the graph, with readable row labels, day selection and synchronized horizontal scrolling.
- Allow observation choices to be deselected and coverline edits to be saved or cancelled explicitly, without dismissing them on stray taps.
- Keep the mobile feedback button circular and support screenshot attachments with a preview in reports and replies.
- Refresh profile help text and remove the fit-whole-map action from mobile tools.

## 0.12.3 — 2026-10-11

### Fixed

- Keep the bug-report button and report pins above modal backdrops, including native dialogs, without discarding the open editor's draft.
- Hide empty chart notifications immediately and cancel pending animation frames to prevent a dark strip after coverline interactions.
- Update the Ukrainian profile goal labels for cycle observation and postponing pregnancy.

### Changed

- Move Save Map above the mobile chart, remove the mobile plus/minus controls, and move Show all into Tools while retaining pinch zoom.
- Shorten the map import/export description in all supported languages.
- Refine navigation translucency, blur, borders, and shadows.

### Validation

- Pass 135 automated tests, JavaScript syntax checks, and the production build.
- Verify reporting above CSS and native dialogs, selecting a problem area, and returning to the open editor at desktop and mobile widths.
- No database migration or persisted-data format changes. PDF export is unchanged.

## 0.12.2 — 2026-10-06

### Fixed

- Restrict ticket resolution and reopening to server-authorized support administrators, including direct API requests; ordinary users can read and reply only to their own tickets.
- Hide administrator status controls from ordinary users and label their ticket navigation as My reports.
- Clear cached inbox records and administrator permissions when concealing the session or refreshing the inbox.

### Changed

- Display each message writer's saved profile name and photo, using the authenticated account identifier stored by the server. Legacy owner messages use the owner's profile; old support messages without a writer identifier retain the support label. No database migration is required.

## 0.12.1 — 2026-10-06

### Added

- Choose and remove a profile photo from JPG, PNG or WebP files up to 10 MB; crop and resize locally to a compact 256 × 256 JPEG, saved with the account profile and JSON backups.

### Changed

- Distinguish feedback actions by color: peach for sending/new reports, blue for refresh, green for resolution, yellow for reopening and neutral for navigation.
- Place day editor buttons before the saved-day information on phones; keep the desktop order.

## 0.12.0 — 2026-10-06

### Added

- Explain controls, features, headings and calendar/chart days on hover in all four interface languages.
- Show a dismissible new-version bubble, an always-available change summary and a link to GitHub Releases.
- Explain invalid form values next to the field with red highlighting and a brief shake that respects reduced-motion preferences.

- Report interface problems with a bug button, anchored comments, replies and resolved threads; support administrators have a shared inbox backed by authenticated server storage.
- Download individual maps as CSV or landscape PDF with temperature charts and daily observations, alongside the existing JSON backup.

### Improved

- Make feedback a bottom sheet on phones, wrap map actions and long account names, and keep mobile form controls and scrollable dialogs usable with larger text and small screens.

### Fixed

- Route browser authentication through the app origin to avoid dependence on third-party cookies in Safari.
- Show an explicit error when a successful sign-in is followed by a missing session instead of silently returning to the form.

## 0.11.1 — 2026-10-05

### Fixed

- Route browser authentication through the app origin to avoid dependence on third-party cookies in Safari.
- Show an explicit error when a successful sign-in is followed by a missing session instead of silently returning to the form.

## 0.11.0 — 2026-09-27

### Added

- Add Neon Auth email/password accounts with email verification by one-time code, sign-in, sign-out, and password reset.
- Add account-scoped cloud storage for profiles, maps, observations, coverlines, fertile ranges, summaries, and the active map through Neon Postgres.
- Keep a durable local cache and upload queue for offline changes, retries, lost responses, and recovery backups.
- Add server-side JWT verification, account ownership checks, input validation, size limits, version checks, and private database storage with row-level security enabled.
- Add a cloud status indicator with retry, local backup, and explicit conflict recovery actions.
- Add database migration and integration-check scripts for Neon environments.

### Changed

- Keep existing maps separated by verified account and upload account-assigned local data when cloud storage is empty.
- Require a verified, unexpired account session before opening the tracker.
- Improve mobile navigation, touch controls, graph/calendar switching, zoom controls, and responsive layout.
- Align desktop colors and shared interface icons with the refreshed mobile design.

### Fixed

- Fix automatic cloud-save scheduling in the browser so creating a map reaches the server sync queue correctly.
- Prevent stale tabs or devices from overwriting newer cloud data; retain local recovery data before switching versions.
- Prevent database credentials from entering the client bundle or Vercel deployment archive.

### Validation

- Pass 109 automated tests, production build, real Neon persistence/isolation/concurrency checks, and browser cloud-save regression check.

## 0.10.9 — 2026-09-27

### Changed

- Show cycle-day numbers in the fertile-day picker, including month and cycle boundaries; retain keyboard focus when toggling a day.
- Open the active map from the summary card in the main menu; disable the card when no map is active.
- Render chart geometry separately during zoom, animate zoom buttons, and keep the moving two-finger anchor stable on both axes.
- Replace the phone Graph / Calendar labels with accessible icons and remove the wide tab background.
- Replace every phone observation-row label with a consistently sized icon, including a palette for Color and P for both peak rows; retain translated accessible labels and desktop captions.
- Standardize interface icons to 20 px and icon tiles to 32 px; align mobile observation values with their row icons. Use a single circle for Openness and linked male/female symbols for Sex.
- Enlarge the mobile Graph / Calendar icons to 28 px and align their controls with Profile / Summary; style Save Map with the app's peach gradient and a save icon.
- Use Suchý, Vlhký, and Mokrý for the Czech sensation options.
- Add an upper-right EN / UA / CZ / SK language switch with English as the default and a saved local preference. Translate application labels, calendars, editors, and summaries without replacing form drafts or translating user data.
- Draw cycle boundaries in solid red through the chart and observation rows, and make horizontal and vertical coverlines solid.

## 0.10.8 — 2026-09-10

### Changed

- Add editable cycle summaries, calendar calculations, and 6/12-cycle history across local maps; keep shared maps separate and exclude incomplete or conflicting records.
- Replace the sidebar avatar placeholder with cycle results and add mobile Profile and Summary buttons.
- Make the summary editor full-screen on phones, with fixed equal-size actions, numeric inputs, and independent content scrolling.
- Lock background scrolling for all modals and close native dialogs during navigation.
- Reuse observation history while editing summary fields; BBT results still use chart markers rather than automatic temperature-rule detection.

## 0.10.7 — 2026-09-07

### Changed

- Give phones a Graph / Calendar switch that preserves the selected day and chart zoom.
- Fit the full temperature chart to the phone viewport, add Show all, and zoom both axes for detailed editing.
- Move Day record and Tools below the chart; keep tool feedback and actions clear of the data.
- Combine the day summary with existing editors, and include Fertile range in the mobile Tools menu.
- Keep observation rows available through Show observations and retain the desktop layout.
- Refine mobile controls with subtle tool icons, the shared orange accent, and a neutral Fertile range button.
- Add brief panel and button animations that respect reduced-motion preferences.
- Support two-finger chart zoom anchored between the fingers, with native one-finger scrolling and inertia.
- Keep the visible chart position when using zoom buttons and prevent gestures from selecting chart cells.
- Require a tap to select coverlines before dragging them on touch screens.
- Improve mobile touch targets, form text, narrow layouts, safe-area spacing, and chart gesture guidance.

## 0.10.6 — 2026-09-07

### Changed

- Give main screens and day editors individual hash URLs with browser Back/Forward support.
- Restore the selected map and editor date from the URL after refresh; validate missing maps and invalid routes.
- Return profile and create-map Back buttons to the previous page, with a safe fallback for direct links.
- Route map creation and opening through the same navigation path so header state stays consistent.
- Remove delayed editor transitions and animation-dependent save callbacks; keep the calendar month when returning from an editor.
- Match the Profile and Actions heading sizes.

### Fixed

- Hide header navigation reliably during initial profile setup.
- Reject inherited object properties as map IDs.

### Validation

- Regression tests cover browser history, refresh, map switching, missing maps, invalid dates, setup guards, and modal cleanup without animation events.
- Existing persistence, backup/import, chart and cycle-calculation tests remain in place. No storage-format migration is required.

## 0.10.5 — 2026-09-02

### Added

- Added a Cancel button to the Cross cells action pill so an unfinished selection can be discarded directly from the pill.
- Made both Coverlines fully adjustable: each line can be moved and each endpoint can be dragged independently to change its length or break and rebuild the L shape.

### Changed

- Limited the chart scale, temperature entry, imported measurements, crossed cells, and Coverline positions to 36.00–37.40 °C.
- Gave selected fertile and period calendar days soft green and red gradients at 30% opacity.
- Changed Save Map to persist the active map without closing it or leaving the chart, with a confirmation message after saving.

## 0.10.4 — 2026-08-24

### Changed

- Limited temperature entry, imported measurements, crossed temperature cells, and the chart scale to 36–38 °C.
- Split the application entry point and UI layer into smaller feature modules without changing the user workflow.
- Consolidated styling behind one CSS entry point while keeping base and theme rules maintainable.
- Strengthened persisted-data normalization and observation validation.

### Fixed

- Made cycle-day calculations safe across daylight-saving time changes.
- Restored in-memory state to the last durable snapshot when browser persistence fails.
- Preserved unfinished chart-tool state after failed saves and consistently cleared transient modes when resetting or changing screens.
- Removed duplicate active-map persistence and other dead or duplicated state paths.
- Returned directly to the chart after saving a marker instead of opening the Edit Day menu.
- Updated the marker field heading to match the selected BBT, mucus, or cervix peak type.

### Tests

- Added regression coverage for DST boundaries, malformed imported observations, persistence rollbacks, and transient chart state.
- Verified the release with 57 automated tests, a production build, and an isolated browser smoke test.

## 0.10.3 — 2026-08-24

### Changed

- Centralized chart interaction cleanup so Coverlines, crossed cells, and marker modes reset consistently when switching tools or screens.
- Simplified restore flows while preserving validation, persistence, and transient selection cleanup.
- Reused calculated cycle starts when building chart columns and consolidated repeated day-entry updates.

### Fixed

- Cycle identifiers now advance only when a new cycle start occurs.

## 0.10.2 — 2026-08-21

### Changed

- Coverlines can now be dragged by either arm or moved together from their shared corner while retaining their existing L shape; vertical coverlines snap to both cell edges and centers.
- The Coverlines button now creates the complete L shape with one chart click and shows a bottom-center placement hint.
- Cross-cell selection now adds a Save control to its bottom instruction pill instead of using a confirmation modal.
- Instruction pills for Coverlines, Cross cells, and Markers remain visible until their action is completed or cancelled.
- Existing Coverlines can be selected for a highlighted drag state and deleted as a complete L shape from the bottom action pill.
- A selected Coverline is deselected when the user clicks away from it.

## 0.10.1 — 2026-08-20

### Changed

- Calendar opens on the latest month represented in the active map, falling back to the local current month for empty maps.
- Crossed temperature-chart cells now use green lines.
- Horizontal and vertical coverlines meet at a shared origin and render as an L shape.

## 0.10.0 — 2026-08-18

### Added

- Per-map JSON backup export with saved author profiles and cycle observations.
- Shared-map import that preserves the recipient's profile and existing maps.
- Validation of imported application data.
- User-facing import and export controls in My Maps.
- Git contribution, release, and CI conventions.
- Two-branch workflow with stable `main` and working `develop`.

### Changed

- Refactored browser persistence behind a dedicated local-storage adapter.
- Improved resilience when loading persisted application state.
- Added pastel styling for map export and delete actions.

## 0.9.0 — 2026-08-17

### Added

- Shared `core.js` utilities and dependency-free unit tests.
- Automated syntax, test, and production-build checks.

### Changed

* Refactored shared utilities out of feature-specific modules.
* Hardened profile and map persistence against malformed local data.
* Improved cycle boundary detection for sparse observations.
* Removed circular imports from chart rendering.
* Simplified map controls and removed deprecated cycle navigation controls.
* Updated the chart to display all columns of the current map.
* Unified buttons, typography, spacing, cards, navigation, and modal layouts.
* Refined the pastel visual design across the application.
* Improved desktop, tablet, and mobile layouts.
* Improved calendar readability on narrow screens.
* Improved map action layouts for touch devices.
* Improved modal centering, scrolling, and short-screen behavior.
* Added safe-area handling for mobile devices with display cutouts.
* Prevented unintended horizontal page overflow.

### Security

- Rendered day notes and custom observation text with text nodes.
- Escaped map identifiers used in HTML attributes.

## 0.8.0 — before 2026-08-17

- Previous active-prototype milestone. Earlier changes remain available in Git history.

## 0.5.0 — 2026-05-30

### Changed

- Split application code into store.js, domain.js, chart.js and ui.js.
- Refactor canvas rendering, clean up code, and add explanatory comments.

Historical notes reconstructed from the existing v0.5.0 tag annotation and tagged commit.
