# F005 · Accounts and admin simulation

Baseline `8afdbbc`. Add native Argon2id accounts, expiring opaque sessions and operator-only promotion. Use the existing delivery transaction for admin requests. Verify role injection, invalid credentials, duplicate accounts, revocation, expiry and denial without a write. Add sign-in and logout to the live page.

## Verification

The native Node API required raising the backend minimum to 24.7.0. No dependencies were added. Both builds passed locally with 11 backend and two frontend tests. Real HTTP checks covered normalized duplicate signup, forged role, invalid password, throttle, malformed input, logout, expiry, fan denial and one successful admin delivery. The in-memory UI token is cleared on reload.
