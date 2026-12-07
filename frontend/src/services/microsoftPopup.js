import {msal} from '../auth/msal';
export const popupRedirectUri = new URL('/msal-redirect.html', window.location.origin).href;
let pending=false;
export async function connectMicrosoft({account,scopes}) {
  if(pending) throw new Error('Eine Microsoft-Anmeldung läuft bereits.');
  pending=true;
  try {
    const response=await msal.acquireTokenPopup({account,scopes,redirectUri:popupRedirectUri});
    if(response.account?.homeAccountId!==account.homeAccountId) throw new Error('Bitte dasselbe Microsoft-Konto wie im CRM verwenden.');
    return response;
  } catch(e) {
    if(['popup_window_error','empty_window_error'].includes(e.errorCode)) throw new Error('Bitte Popups für das CRM erlauben und erneut verbinden.');
    if(e.errorCode==='user_cancelled') throw new Error('Microsoft-Anmeldung abgebrochen.');
    throw e;
  } finally {pending=false;}
}
