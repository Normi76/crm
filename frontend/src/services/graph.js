import {connectMicrosoft,popupRedirectUri} from './microsoftPopup';
import {msal,authReady} from '../auth/msal';
import {InteractionRequiredAuthError} from '@azure/msal-browser';
const root='https://graph.microsoft.com/v1.0';
const scopes=['Mail.Read','Mail.Send'];
export async function connectGraph(){await authReady;const account=msal.getActiveAccount();if(!account)throw Error('Keine Anmeldung');await connectMicrosoft({account,scopes});}
export async function graph(path,options={}){
 await authReady;const account=msal.getActiveAccount();if(!account)throw Error('Keine Anmeldung');
 let token;try{token=(await msal.acquireTokenSilent({account,scopes,redirectUri:popupRedirectUri})).accessToken;}catch(e){if(e instanceof InteractionRequiredAuthError)throw Error('Bitte Microsoft Graph verbinden.');throw e;}
 const url=new URL(path.startsWith('https:')?path:root+path);if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/me/'))throw Error('Ungültiger Graph-Endpunkt');
 const response=await fetch(url,{...options,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'outlook.body-content-type="text"',...options.headers},cache:'no-store'});
 if(!response.ok){const e=await response.json().catch(()=>({}));throw Error(e.error?.message||`Graph HTTP ${response.status}`);}
 if(response.status===202||response.status===204)return null;return response.json();
}
