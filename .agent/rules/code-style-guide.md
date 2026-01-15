---
trigger: always_on
---

## WebView & Development Rules

Optimize workflow considering the characteristics of WebView development.

- **WebView Context:** All UI modifications assume a WebView environment. Native Bridge calls (e.g., `window.ReactNativeWebView`) must be managed in dedicated bridge modules.
- **Imports:** Always verify that no imports are missing after adding or modifying code.
- **i18n:** All UI text must support internationalization (i18n) by default.
- **Performance:** Prioritize logical integrity and passing tests over visual validation. (Browser testing is performed by the user).

---

deploy 와 build 는 사용자가 한다.
