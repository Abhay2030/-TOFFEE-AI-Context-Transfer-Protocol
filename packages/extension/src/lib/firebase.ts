import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
} from "firebase/auth/web-extension";

const firebaseConfig = {
  // These values come from Vite env vars, not hardcoded.
  // Set them in .env.production before building for submission.
  // Firebase web API keys are not secret (they're restricted by Firebase
  // Security Rules), but env vars keep them out of source scanners.
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const GOOGLE_CLIENT_ID =
  "43583534571-9pfhr8h8akdv2f4hf91glud3df7qfgcj.apps.googleusercontent.com";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

/**
 * Sign in with Google using chrome.identity.launchWebAuthFlow.
 *
 * This is the correct approach for Manifest V3 extensions — it avoids
 * the signInWithPopup/signInWithRedirect methods which cannot work
 * inside extension popups due to MV3 CSP restrictions.
 *
 * Flow:
 * 1. Opens Google OAuth consent screen via chrome.identity
 * 2. Extracts the access_token from the redirect URL
 * 3. Creates a Firebase credential and signs in
 */
export async function signInWithGoogle(): Promise<void> {
  const redirectUrl = chrome.identity.getRedirectURL();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUrl);
  authUrl.searchParams.set("response_type", "token");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "consent");

  const responseUrl = await new Promise<string>((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      { url: authUrl.toString(), interactive: true },
      (callbackUrl) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!callbackUrl) {
          reject(new Error("No callback URL returned from auth flow"));
          return;
        }
        resolve(callbackUrl);
      }
    );
  });

  // Extract the access_token from the URL fragment
  const url = new URL(responseUrl);
  const hashParams = new URLSearchParams(url.hash.substring(1));
  const accessToken = hashParams.get("access_token");

  if (!accessToken) {
    throw new Error("No access token found in OAuth response");
  }

  // Create Firebase credential and sign in
  const credential = GoogleAuthProvider.credential(null, accessToken);
  await signInWithCredential(auth, credential);
}
