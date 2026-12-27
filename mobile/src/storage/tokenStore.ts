import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'farmos_token';
const SAVED_LOGIN_KEY = 'farmos_saved_login';
const SAVED_PASS_KEY = 'farmos_saved_pass';

// Token and remembered credentials live only in OS keystore-backed secure storage, never in plain preferences.
export const tokenStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: (t: string) => SecureStore.setItemAsync(TOKEN_KEY, t),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
  getSavedLogin: () => SecureStore.getItemAsync(SAVED_LOGIN_KEY),
  setSavedLogin: (u: string) => SecureStore.setItemAsync(SAVED_LOGIN_KEY, u),
  clearSavedLogin: () => SecureStore.deleteItemAsync(SAVED_LOGIN_KEY),
  getSavedPassword: () => SecureStore.getItemAsync(SAVED_PASS_KEY),
  setSavedPassword: (p: string) => SecureStore.setItemAsync(SAVED_PASS_KEY, p),
  clearSavedPassword: () => SecureStore.deleteItemAsync(SAVED_PASS_KEY),
};
