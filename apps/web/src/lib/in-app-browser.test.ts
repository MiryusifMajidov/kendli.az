import { expect, it } from "vitest";
import { chromeLink, isInAppBrowser } from "./in-app-browser";

const CHROME = "Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const FACEBOOK = "Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]";
const INSTAGRAM_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 Instagram 350.0.0.0";

it("recognises browsers inside other apps", () => {
  expect(isInAppBrowser(FACEBOOK)).toBe(true);
  expect(isInAppBrowser(INSTAGRAM_IOS)).toBe(true);
  expect(isInAppBrowser(CHROME)).toBe(false);
});

it("offers the Chrome link on Android only and keeps the address", () => {
  const href = "https://sifte.az/giris?next=%2Felan%2F1";
  expect(chromeLink(FACEBOOK, href)).toBe("intent://sifte.az/giris?next=%2Felan%2F1#Intent;scheme=https;package=com.android.chrome;end");
  expect(chromeLink(INSTAGRAM_IOS, href)).toBeNull();
});
