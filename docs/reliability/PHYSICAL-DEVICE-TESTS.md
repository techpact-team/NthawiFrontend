# Physical-device validation (FE-19)

**Status: NOT EXECUTED.** No physical devices were available in this environment. Nothing below has passed. Emulated results in [FRONTEND-TEST-RESULTS.md](FRONTEND-TEST-RESULTS.md) are not evidence of device behaviour.

Run these checks against a staging deployment of the exact frontend/backend pair (HTTPS is required for service workers, the camera, geolocation and WebAuthn). Record each result as PASS, FAIL or BLOCKED, with the device, OS and browser version, and the date.

## Devices

| # | Device class | Example | Browser |
|---|---|---|---|
| D1 | Affordable Android, 2–3 GB RAM | Tecno, Itel or Samsung A0x | Chrome (current) |
| D2 | Modern Android | Pixel or Samsung A5x | Chrome |
| D3 | iPhone | iPhone 11 or newer, iOS 17+ | Safari (installed to the Home Screen) |
| D4 | Tablet | Android tablet or iPad | Chrome / Safari |
| D5 | Desktop | Windows or macOS | Chrome, Edge, Firefox |

## Checklist

| ID | Check | Expected | D1 | D2 | D3 | D4 | D5 |
|---|---|---|---|---|---|---|---|
| P1 | Install the PWA (Android: install prompt; iOS: Share → Add to Home Screen) | Nthawi icon and name; opens standalone | | | | | |
| P2 | Launch from the home screen after a device restart | App opens; session state shown correctly | | | | | |
| P3 | Sign in as an employee, then on Home select **Prepare offline attendance** | "This shift is prepared for offline capture." | | | | | |
| P4 | Enable airplane mode, close the app fully, then reopen it from the home screen | Offline attendance shell, "Prepared shift" shown | | | | | |
| P5 | Save arrival, background the app for 10 min, resume, then save departure | Both shown as "saved locally"; "not a verified clock-in" text visible | | | | | |
| P6 | Restart the phone while offline, then reopen | Both saved times still listed | | | | | |
| P7 | Disable airplane mode | Shell returns to the app; "submitted for employer review"; owner sees one pending correction | | | | | |
| P8 | Weak or intermittent signal during P7 (walk out of coverage mid-send) | "waiting to retry"; later exactly one correction | | | | | |
| P9 | GPS permission prompt, deny, then re-enable in settings | Clear guidance; no attendance recorded while denied | | | | | |
| P10 | Camera permission and real printed QR scan | Check-in recorded; camera light off after closing | | | | | |
| P11 | Manual PIN fallback | Check-in recorded with correct PIN; wrong PIN rejected | | | | | |
| P12 | WebAuthn registration (supervised code) and verified clock-in | Device approved; clock-in requires biometric/PIN | | | | | |
| P13 | Service worker update: deploy a new build with the app open | Update banner; refresh keeps unsent offline times | | | | | |
| P14 | Mobile keyboard on Add employee (owner) | Fields and the Create invitation button stay reachable | | | | | |
| P15 | 320–414 px phones and landscape | No horizontal page scroll; tables scroll inside their frame | | | | | |
| P16 | Sign out with unsent offline times, then sign in as another user | Warning before sign-out; the other user sees no drafts | | | | | |

## iPhone location timestamps (release blocker)

**Status: NOT EXECUTED; blocks release.** Playwright WebKit reports `GeolocationPosition.timestamp` in microseconds. Since `ffb8090`, `normalizeLocationTimestamp` in `lib/geo.ts` turns such readings into milliseconds before the unchanged freshness checks, and emulated WebKit check-in passes. Whether real iOS Safari reports milliseconds (the specification) or microseconds is unverified, and emulation is not evidence either way.

On D3 (iPhone, iOS 17+), first in Safari, then installed to the Home Screen, against staging (HTTPS) with location services on and a workplace whose radius includes the test position:
1. Open `https://<staging>/employee/clock` signed in as a test employee. In Safari's Web Inspector (Mac: Develop → the iPhone → the page), run `navigator.geolocation.getCurrentPosition(p => console.log(p.timestamp, Date.now(), p.timestamp / Date.now()))` and record the three values. Expected ratio ≈ 1 (milliseconds); ≈ 1000 means microseconds.
2. Clock in with **Enter PIN** (P11), then with a printed **QR** poster (P10). Expected: "Check-in recorded" within one attempt; never "Waiting for a valid, fresh location reading…" for more than a few seconds outdoors.
3. As the owner, open the attendance record: the captured location time must be within a minute of the real check-in time (a value in the far future or past means the unit was misread).
4. Repeat 2 with location permission denied (P9): clear guidance, no attendance recorded.
5. Record device model, iOS and Safari versions, the step 1 values and PASS/FAIL for steps 2–4 in the table above (D3 column).

If step 1 shows microseconds and step 2 passes, the normalizer is confirmed on hardware. If step 2 fails, do not release: capture the step 1 values and the on-screen message.

## Known platform limitations

- **iOS Safari:** no install prompt (manual Add to Home Screen); storage of an installed PWA is separate from Safari tabs; script-written storage may be evicted after about 7 days of non-use; no Background Sync (not used by Nthawi).
- **Firefox Android:** installation support varies by version; the offline shell works wherever service workers work.
- **Private or incognito windows:** IndexedDB may be unavailable or cleared on close. The app reports that offline storage is unavailable rather than claiming a save.
