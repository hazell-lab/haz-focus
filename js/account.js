// the account section in settings
import { endSession, callCloud, finishSignIn, forgetAccount, getAccount, isCloudReady, startSignIn } from "./cloud.js";
import { FOCUS_SESSIONS_KEY, personalKeys, TASKS_KEY } from "./config.js";
import { openConfirm } from "./dialogs.js";
import {
  accountDeleteBtn,
  accountDeleteRow,
  accountLive,
  accountOther,
  accountReplaceBtn,
  accountSection,
  accountSignInBtn,
  accountSignOutBtn,
  accountStatus,
  accountSyncBtn,
  accountTitle
} from "./dom.js";
import { removeStorage, writeStorage } from "./storage.js";
import { forgetSync, getSyncStatus, onSyncStatus, setupSync, syncNow, withLock } from "./sync.js";
import { showToast } from "./toast.js";

const statusTexts = {
  off: "Waiting to sync",
  syncing: "Syncing",
  offline: "Your account can not be reached. Changes are saved here and sync later.",
  signedout: "Your sign in has ended. Sign in again to keep syncing, your tasks are still here.",
  failed: "Something went wrong while syncing. Your tasks are still saved here.",
  other: "This browser still has tasks from another account. Nothing is synced until you choose."
};

function describeStatus() {
  const status = getSyncStatus();
  if (status.name === "synced") {
    return "Synced at " + new Date(status.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return statusTexts[status.name];
}

// the automatic sync every minute is only worth hearing about when something is wrong
function announceStatus(account, text) {
  const status = getSyncStatus();
  const isRoutine = status.name === "syncing" || status.name === "synced";
  let message = account && status.name !== "off" ? text : "";
  if (status.isQuiet && isRoutine) {
    // keep a problem until a sync worked again, so it is not repeated every minute
    if (status.name === "syncing") {
      return;
    }
    message = "";
  }
  if (accountLive.textContent !== message) {
    accountLive.textContent = message;
  }
}

function renderAccount() {
  accountSection.hidden = !isCloudReady();
  if (accountSection.hidden) {
    return;
  }
  const account = getAccount();
  const status = getSyncStatus().name;
  accountTitle.textContent = account ? "Signed in as " + account.label : "Sync across your devices";
  const text = account
    ? describeStatus()
    : "Optional, everything works without an account. Signing in adds the tasks, focus time, name and timer settings in this browser to your account, stored with Supabase.";
  if (accountStatus.textContent !== text) {
    accountStatus.textContent = text;
  }
  announceStatus(account, text);
  accountSignInBtn.hidden = Boolean(account) && status !== "signedout";
  accountSyncBtn.hidden = !account || status === "signedout" || status === "other";
  accountSyncBtn.disabled = status === "syncing";
  accountSignOutBtn.hidden = !account;
  accountOther.hidden = !account || status !== "other";
  accountDeleteRow.hidden = !account || status === "signedout";
}

// added to questions about replacing or deleting tasks
export function getSyncWarning() {
  return getAccount() ? " This changes your account and your other devices too." : "";
}

async function handleSignIn() {
  accountSignInBtn.disabled = true;
  try {
    await startSignIn();
  } catch (error) {
    accountSignInBtn.disabled = false;
    showToast("Sign in could not be started.", "error");
  }
}

async function handleSignOut() {
  accountSignOutBtn.disabled = true;
  // send the last changes first
  await syncNow();
  await withLock(endSession);
  accountSignOutBtn.disabled = false;
  renderAccount();
  accountSignInBtn.focus();
  showToast("Signed out. Your tasks stay in this browser.");
}

// the person chose the account's tasks over the ones left by someone else
function handleReplace() {
  openConfirm("Use this account's tasks", "This removes the tasks and focus time in this browser and loads the ones in your account. Download a backup first if you want to keep them.", "Remove and load", async function () {
    await withLock(async function () {
      forgetSync();
      writeStorage(TASKS_KEY, "[]");
      writeStorage(FOCUS_SESSIONS_KEY, "[]");
      personalKeys.forEach(removeStorage);
    });
    // start fresh, the account is loaded with the page
    location.reload();
  });
}

function handleDeleteAccount() {
  openConfirm("Delete account", "This deletes your account and everything saved in it. It can not be undone. The tasks in this browser stay here.", "Delete account", async function () {
    accountDeleteBtn.disabled = true;
    try {
      await withLock(async function () {
        await callCloud("/rest/v1/rpc/delete_account", { method: "POST", body: {} });
        forgetAccount();
        forgetSync();
      });
      showToast("Account deleted", "delete");
    } catch (error) {
      showToast("Your account could not be deleted. Try again later.", "error");
    }
    accountDeleteBtn.disabled = false;
    renderAccount();
  });
}

export async function setupAccount() {
  renderAccount();
  if (!isCloudReady()) {
    return;
  }
  onSyncStatus(renderAccount);
  accountSignInBtn.addEventListener("click", handleSignIn);
  accountSyncBtn.addEventListener("click", syncNow);
  accountSignOutBtn.addEventListener("click", handleSignOut);
  accountReplaceBtn.addEventListener("click", handleReplace);
  accountDeleteBtn.addEventListener("click", handleDeleteAccount);
  setupSync();

  const result = await finishSignIn();
  if (result === "done") {
    showToast("Signed in");
  } else if (result === "failed") {
    showToast("Sign in did not work. Please try again.", "error");
  }
  renderAccount();
  syncNow();
}
