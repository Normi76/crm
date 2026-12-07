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
  await authReady;

  return redirectRequest ??= msal.loginRedirect({
    ...loginRequest,
    prompt: "select_account"
  }).finally(() => { redirectRequest = null; });
}

export async function logout() {
  await authReady;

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
  try {
    const response =
      await msal.acquireTokenSilent({
        ...loginRequest,
        account
      });

    return response.accessToken;

  } catch (error) {
    if (
      error instanceof InteractionRequiredAuthError
    ) {
      await msal.acquireTokenRedirect({
        ...loginRequest,
        account
      });

      throw new Error(
        "Microsoft-Anmeldung wird erneuert."
      );
    }

    throw error;
  }
  })().finally(() => { tokenRequest = null; });
  return tokenRequest;
}
