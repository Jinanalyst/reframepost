// Why a LinkedIn connection failed, from the callback's ?reason= code. Shared by onboarding and Settings › Accounts.
const LI_REASONS: Record<string, string> = {
  user_cancelled_login: "You cancelled the LinkedIn sign-in.",
  user_cancelled_authorize: "You cancelled the LinkedIn permission screen.",
  unauthorized_scope_error: "The LinkedIn app isn't allowed these permissions yet. In the LinkedIn developer portal, add the products \"Share on LinkedIn\" and \"Sign In with LinkedIn using OpenID Connect\".",
  state_mismatch: "The sign-in session expired or was opened in another tab. Try again from this page.",
  token_invalid_client: "LinkedIn rejected the app credentials. Check LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET.",
  token_invalid_redirect_uri: "Redirect URL mismatch. Add https://reframepost.site/api/linkedin/callback in the LinkedIn app's Auth tab.",
  token_invalid_request: "LinkedIn rejected the request. Usually a redirect URL or client secret mismatch.",
  encryption_key: "Server setting missing: TOKEN_ENCRYPTION_KEY (or TOKEN_ENC_KEY) must be 64 hex characters.",
  no_access: "Your account doesn't have access yet.",
};
export const linkedinError = (r?: string) => `LinkedIn connection failed${r ? ` (${r})` : ""}. ${(r && LI_REASONS[r]) || "Try again."}`;
