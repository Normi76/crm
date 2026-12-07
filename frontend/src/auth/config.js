export const authConfig = {
  auth: {
    clientId: "32000803-45c4-48c5-b2a3-b3b73ad5bf07",
    authority:
      "https://login.microsoftonline.com/d4ce7a14-6ba6-4988-9d6b-7bfddd871061",
    redirectUri:
      "https://crm.klebs-hartmann.de",
    postLogoutRedirectUri:
      "https://crm.klebs-hartmann.de",
    navigateToLoginRequestUrl: false
  },

  cache: {
    cacheLocation: "sessionStorage"
  }
};

export const loginRequest = {
  scopes: [
    "api://d21d76e8-7215-49e2-94ac-0f6293c5b4ea/access_as_user"
  ]
};
