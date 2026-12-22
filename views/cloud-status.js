import { downloadFile } from '../browser-download.js';
import { setText, translateDOM } from "../i18n.js";
import { serializeBackup, backupFilename } from "../backup.js";
import { cloudStatusInfo, publishCloudStatus, setCloudActions } from "../storage/cloud-status-feed.js";

const BACKUP_URL_LIFETIME_MS = 1000;

export function setupCloudStatus(cloud) {
  const panel = document.getElementById("cloudStatusPanel");
  const message = panel.querySelector("[data-cloud-message]");
  const retry = panel.querySelector("[data-cloud-retry]");
  const reload = panel.querySelector("[data-cloud-reload]");
  const backup = panel.querySelector("[data-cloud-backup]");
  const download = () => {
    downloadFile(serializeBackup(cloud.snapshot()), 'application/json', backupFilename(), {
      urlLifetimeMs: BACKUP_URL_LIFETIME_MS,
      attachToDocument: false,
    });
  };
  const render = state => {
    const info = cloudStatusInfo(state);
    setText(message, info.message);
    panel.dataset.warning = info.warning;
    retry.hidden = !info.retry;
    reload.hidden = !info.reload;
    backup.hidden = !info.backup;
    publishCloudStatus(state);
  };
  const loadCloud = async () => {
    download();
    await cloud.loadCloud();
    location.reload();
  };
  setCloudActions({ retry: () => cloud.check(), backup: download, reload: loadCloud });
  cloud.onStatus = render;
  render(cloud.statusValue || "loading");
  translateDOM(panel);
  backup.onclick = download;
  retry.onclick = () => { void cloud.check(); };
  reload.onclick = async () => {
    reload.disabled = true;
    try { await loadCloud(); } catch { render("error"); }
    finally { reload.disabled = false; }
  };
}
