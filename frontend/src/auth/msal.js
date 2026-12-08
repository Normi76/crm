import {
  PublicClientApplication,
  InteractionRequiredAuthError
} from "@azure/msal-browser";

import {
  authConfig,
  loginRequest
} from "./config";

export const msal =
  new PublicClientApplication(authConfig);

let redirectToken = null;
let tokenRequest = null;
let redirectRequest = null;
const transient = error => ['timed_out','monitor_window_timeout','monitor_popup_timeout','network_error','no_network_connectivity'].includes(error?.errorCode);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function notify(error) {
  const message = transient(error) ? 'Microsoft-Anmeldung hat nicht rechtzeitig geantwortet. Bitte erneut anmelden.' : 'Microsoft-Sitzung muss überprüft werden. Bitte erneut anmelden.';
  window.dispatchEvent(new CustomEvent('kh-auth-recovery', {detail: message}));
  return new Error(message);
}


export const authReady = (async () => {
  await msal.initialize();

  const response =
    await msal.handleRedirectPromise();

  if (response?.account) {
    msal.setActiveAccount(response.account);
    if (response.accessToken && response.scopes?.some(scope => scope.toLowerCase() === loginRequest.scopes[0].toLowerCase())) {
      redirectToken = response;
    }
  } else {
    const accounts = msal.getAllAccounts();

    if (accounts.length === 1) {
      msal.setActiveAccount(accounts[0]);
    }
  }

  return msal.getActiveAccount();
})();

export async function login() {
  await msal.initialize();
  await authReady.catch(() => null);

  return redirectRequest ??= msal.loginRedirect({
    ...loginRequest,
    prompt: "select_account"
  }).finally(() => { redirectRequest = null; });
}

export async function logout() {
  await msal.initialize();
  await authReady.catch(() => null);

  redirectToken = null;
  return msal.logoutRedirect({
    account: msal.getActiveAccount()
  });
}

export async function getAccessToken() {
  await authReady;

  const account = msal.getActiveAccount();

  if (!account) {
    throw new Error(
      "Keine Microsoft-Anmeldung vorhanden."
    );
  }

  if (redirectToken?.account?.homeAccountId === account.homeAccountId && redirectToken.expiresOn?.getTime() > Date.now() + 60000) {
    return redirectToken.accessToken;
  }
  if (tokenRequest) return tokenRequest;
  tokenRequest = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await msal.acquireTokenSilent({...loginRequest, account});
        return response.accessToken;
      } catch (error) {
        if (transient(error) && attempt === 0) { await delay(1000); continue; }
        if (transient(error) || error instanceof InteractionRequiredAuthError || error?.errorCode === 'interaction_in_progress') throw notify(error);
        throw error;
      }
    }
  })().finally(() => { tokenRequest = null; });
  return tokenRequest;
}

// Explicit user action only; no automatic redirects or broad storage deletion.
export async function recoverLogin() {
  await msal.initialize();
  await authReady.catch(() => null);
  if (redirectRequest) return redirectRequest;
  if (tokenRequest) await tokenRequest.catch(() => null);
  redirectToken = null;
  return redirectRequest ??= (async () => {
    await msal.clearCache();
    await msal.loginRedirect({...loginRequest, prompt: 'select_account'});
  })().finally(() => { redirectRequest = null; });
}
