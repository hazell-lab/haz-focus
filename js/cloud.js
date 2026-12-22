// signing in and talking to supabase, with plain fetch
import { CLOUD_KEY, CLOUD_URL } from "./cloud-config.js";
import { CLOUD_SESSION_KEY, CLOUD_VERIFIER_KEY } from "./config.js";
import { readJson, readStorage, removeStorage, writeStorage } from "./storage.js";

const REQUEST_TIMEOUT = 20000;

// kind is offline (try again later), signedout (sign in again) or failed
export class CloudError extends Error {
  constructor(kind, message) {
    super(message || kind);
    this.kind = kind;
  }
}

export function isCloudReady() {
  return CLOUD_URL !== "" && CLOUD_KEY !== "";
}

// the signed in person and their tokens, or null
export function getAccount() {
  const saved = isCloudReady() ? readJson(CLOUD_SESSION_KEY) : null;
  return saved && saved.userId && saved.refreshToken ? saved : null;
}

function saveAccount(reply) {
  const user = reply.user || {};
  const details = user.user_metadata || {};
  writeStorage(CLOUD_SESSION_KEY, JSON.stringify({
    userId: user.id,
    label: details.user_name || user.email || "your account",
    accessToken: reply.access_token,
    refreshToken: reply.refresh_token,
    expiresAt: Date.now() + Number(reply.expires_in) * 1000
  }));
}

export function forgetAccount() {
  removeStorage(CLOUD_SESSION_KEY);
}

async function send(path, token, options) {
  const headers = { apikey: CLOUD_KEY, "Content-Type": "application/json", ...options.headers };
  if (token) {
    headers.Authorization = "Bearer " + token;
  }
  try {
    return await fetch(CLOUD_URL + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
  } catch (error) {
    throw new CloudError("offline");
  }
}

function checkReply(response) {
  if (response.ok) {
    return;
  }
  if (response.status === 401) {
    throw new CloudError("signedout");
  }
  // busy, paused or having trouble, worth another try
  if (response.status === 429 || response.status >= 500) {
    throw new CloudError("offline");
  }
  throw new CloudError("failed", "status " + response.status);
}

// swap the refresh token for new tokens
async function refreshAccount(account) {
  const response = await send("/auth/v1/token?grant_type=refresh_token", "", {
    method: "POST",
    body: { refresh_token: account.refreshToken }
  });
  if (response.status >= 400 && response.status < 500 && response.status !== 429) {
    throw new CloudError("signedout");
  }
  checkReply(response);
  saveAccount(await response.json());
  return getAccount();
}

// a request as the signed in person, only call it while holding the sync lock
export async function callCloud(path, options = {}) {
  let account = getAccount();
  if (!account) {
    throw new CloudError("signedout");
  }
  if (account.expiresAt - Date.now() < 60000) {
    account = await refreshAccount(account);
  }
  let response = await send(path, account.accessToken, options);
  if (response.status === 401) {
    account = await refreshAccount(account);
    response = await send(path, account.accessToken, options);
  }
  checkReply(response);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// ---- sign in with github
// the code in the address only works together with the secret kept in this browser (pkce)

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function startSignIn() {
  const verifier = toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  writeStorage(CLOUD_VERIFIER_KEY, verifier);
  const query = new URLSearchParams({
    provider: "github",
    redirect_to: location.origin + location.pathname,
    code_challenge: toBase64Url(new Uint8Array(hash)),
    code_challenge_method: "s256"
  });
  location.assign(CLOUD_URL + "/auth/v1/authorize?" + query);
}

// back from github, returns "" when there is nothing to do, "done", "cancelled" or "failed"
export async function finishSignIn() {
  if (!isCloudReady()) {
    return "";
  }
  const query = new URLSearchParams(location.search);
  const verifier = readStorage(CLOUD_VERIFIER_KEY);
  if (!verifier || (!query.has("code") && !query.has("error"))) {
    return "";
  }
  removeStorage(CLOUD_VERIFIER_KEY);
  // take the code out of the address and the history
  history.replaceState(null, "", location.pathname);
  if (query.has("error")) {
    return query.get("error") === "access_denied" ? "cancelled" : "failed";
  }
  try {
    const response = await send("/auth/v1/token?grant_type=pkce", "", {
      method: "POST",
      body: { auth_code: query.get("code"), code_verifier: verifier }
    });
    checkReply(response);
    saveAccount(await response.json());
    return getAccount() ? "done" : "failed";
  } catch (error) {
    return "failed";
  }
}

// end this device's session on the server too, it is forgotten here either way
export async function endSession() {
  try {
    await callCloud("/auth/v1/logout?scope=local", { method: "POST" });
  } catch (error) {
    // offline or already over
  }
  forgetAccount();
}
