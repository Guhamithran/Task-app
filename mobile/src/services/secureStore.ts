import * as SecureStore from 'expo-secure-store';

const GEMINI_KEY_STORE = 'trackflow_gemini_api_key';

export async function getStoredGeminiApiKey(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(GEMINI_KEY_STORE);
  } catch {
    return null;
  }
}

export async function setStoredGeminiApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(GEMINI_KEY_STORE);
  } else {
    await SecureStore.setItemAsync(GEMINI_KEY_STORE, trimmed, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
}

export async function clearStoredGeminiApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(GEMINI_KEY_STORE);
}
