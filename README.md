<div align="center">

# Cycle Tracker

A browser app for recording daily observations and reviewing them on a symptothermal cycle chart. You decide how to interpret what you record.

[Live Demo](https://cycle-app-nine.vercel.app) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

**Active prototype** · see the [changelog](CHANGELOG.md) for the current release

</div>

## Active map

The active map brings the calendar, temperature chart, cycle summary and daily observations together. The chart plots basal body temperature on a fixed 0.05 °C grid. A time-adjusted temperature can appear alongside the original measurement.

![Desktop active map with calendar, cycle summary, temperature chart and observation rows](assets/readme/active-map.png)

## On your phone

To use Cycle Tracker like an app, open it in Chrome on Android and choose **Install app** (or **Add to Home screen**) from the menu; on iPhone, use **Share → Add to Home Screen** in Safari. It then opens from its gerbera icon in its own window. An internet connection is still needed: the app checks your sign-in and syncs on start.

The active map opens in Calendar. Switching to Graph keeps the selected day and zoom. Pinch to zoom, swipe to move across the chart or use **Show all** in **Tools** to reset the view. Below the chart, you can reveal the observation rows, expand the selected day's details or open **Day record**.

<table>
  <tr>
    <td valign="top" align="center"><img src="assets/readme/mobile-calendar.png" width="280" alt="Mobile calendar with the selected day and recording controls"></td>
    <td valign="top" align="center"><img src="assets/readme/mobile-graph-compact.png" width="280" alt="Mobile temperature chart with collapsed observations and recording controls"></td>
  </tr>
  <tr>
    <td align="center"><sub>Calendar</sub></td>
    <td align="center"><sub>Temperature graph</sub></td>
  </tr>
</table>

## Record and review a day

Choose a date and open **Edit Day** to record temperature, measurement time, influence factors, bleeding, mucus, cervix observations, sex or other symptoms. **Day Info** brings the saved observations together in a read-only summary.

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/readme/edit-day.png" alt="Edit Day menu with observation categories"></td>
    <td width="50%" valign="top"><img src="assets/readme/day-info.png" alt="Day Info summary with original and adjusted temperatures"></td>
  </tr>
  <tr>
    <td align="center"><sub>Choose what to record</sub></td>
    <td align="center"><sub>Review the saved day</sub></td>
  </tr>
</table>

The browser's Back and Forward buttons work across the main screens and day editors. Reloading an editor restores its map, date and saved values. Leaving or reloading the editor discards unsaved changes.

## Mark up the chart

Use **Fertile range** to select individual days on the calendar. They can be nonconsecutive, and the app highlights them in the calendar and on the chart.

![Fertile range calendar with selected days](assets/readme/fertile-range.png)

Place coverlines, peak markers, arrows and cross-cell marks directly on the chart. To adjust a coverline, select it, drag the line or an endpoint, then save.

![Horizontal and vertical coverlines being edited on the temperature chart](assets/readme/coverlines.png)

## Manage maps

**My Maps** lists saved maps and lets you filter them by kind (your own, shared with you, open or closed), year or month. Create a map, open it, or use a card's **⋯** menu to edit its name, copy it or delete it. Closed maps, such as imported ones, show **Reopen** instead of **Open map**. One map is active at a time. After sign-in, the app opens that map if one exists. Otherwise it opens **My Maps** after profile setup.

![My Maps with filters, import, create, export and the open ⋯ menu with Edit name, Copy and Delete](assets/readme/my-maps.png)

- **Export** downloads a PDF observation card. Excel and JSON appear as disabled options.
- **Import map** accepts original PDF, Excel (.xlsx) and JSON exports from Cycle Tracker. It checks the embedded data and asks for confirmation before adding the map. Existing maps and the recipient's profile are preserved. Imported maps arrive closed, show who shared them and keep the author's name and measurement settings, which cannot be edited.

## Accounts and storage

[Neon Auth setup](docs/auth-setup.md) covers email/password registration, email verification and password reset. **My Profile** stores your name, consultant and an optional JPG, PNG or WebP photo up to 10 MB. Usual measurement time, method and age belong to each map: you set them when creating a map and can change them with **Edit** in the map's profile details.

Profiles, maps and manual annotations sync to Neon Postgres through the authenticated `/api/state` endpoint. Each account has a separate browser cache and a queue for changes awaiting upload. If two devices make conflicting edits, the app offers a local backup before switching to the cloud version. See [cloud storage and recovery](docs/cloud-storage.md).

In-app feedback is currently switched off. [Feedback setup and export details](docs/feedback.md) describe how it works when it is enabled.

## New look (in progress)

A painted "garden" look is being built next to the classic one. **Home** and the sign-in screen have a switch between the two looks, and `?ui=d` opens the new one directly. It has its own Dark mode and Light mode. Both looks read and write the same maps, and the classic look stays the default.

## Local development

The frontend uses vanilla JavaScript, HTML Canvas, CSS and Vite. The Vercel API handles authenticated access to Neon Postgres.

Requires Node.js 20.19+ and npm. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `VITE_NEON_AUTH_URL` before migrating the database.

```bash
npm ci
npm run db:migrate
npx vercel dev
```

For localhost UI development, set `VITE_DEV_AUTH_BYPASS=true` in `.env.development.local` and run `npm run dev`. This mode uses isolated browser storage. Cloud sync and feedback require the server setup.

The home-screen icons and favicon in `public/` are generated from `scripts/app-icons.js`; run `npm run icons` after changing the artwork.

Run `npm run check` for lint, tests and the production build. See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch and release workflow.

## Disclaimer

Cycle Tracker is an educational tool for recording and visualizing observations. It does not provide medical advice, contraception guidance or an automated fertility assessment.
