# Portal72 Login Helper

The extension autofills three credential sets on a fixed list of HTTPS sign-in sites:

- MOES (`moes_id`, `moes_pass`): Gmail and Mozaik
- Medle (`medle_id`, `medle_pass`): Outlook / Microsoft sign-in pages
- ESIS (`esis_id`, `esis_pass`): `ub72.nuudelms.mn`

The Portal72 LMS shortcut opens the class list directly; an existing LMS browser session works without this extension. Install the extension if you want encrypted credential autofill and automatic sign-in submission.

When the vault is unlocked, the extension fills matching credentials and clicks the recognized **Next** or **Sign in** control. CAPTCHA, MFA, account recovery, and any unrecognized steps remain manual; the extension does not bypass them.

## Credential storage and security

- Passwords are encrypted in the browser's extension storage using AES-GCM-256.
- A vault key is derived from the teacher's master passphrase with PBKDF2-SHA-256 (310,000 iterations and a random salt).
- The vault passphrase is kept only in `chrome.storage.session` while unlocked. It is cleared when the browser session ends or the teacher locks the vault.
- Credentials are not sent to Portal72, Supabase, or any extension server. There is no sync between devices; configure each browser profile separately.
- Anyone who knows the vault master passphrase and can use the unlocked browser profile can access the saved accounts. Use a unique master passphrase, lock the vault before leaving a shared computer, and do not share master passwords.
- The extension injects only on the explicit HTTPS domains in `manifest.json` and inspects login input fields there. It may advance a recognized username-only step after the saved username matches, then submits a recognized sign-in control only after both saved fields match. It does not transmit page content.

## Teacher setup (Chrome or Edge)

1. Copy the `portal72-extension` folder to a trusted location on the teacher's computer.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, select **Load unpacked**, and choose the `portal72-extension` folder.
4. Open the extension's **Details → Extension options** page.
5. Create a unique master passphrase with at least 12 characters. Enter the MOES, Medle, and ESIS usernames and passwords in their sections, then select **Шифрлэж хадгалах**.
6. Use the extension icon and **Vault нээх** once after starting the browser. The extension fills matching sign-in forms and submits the recognized sign-in step while the vault is unlocked. Complete CAPTCHA or MFA prompts yourself.
7. Select **Vault түгжих** before leaving a shared or unattended computer.

Existing vaults remain compatible when opened: the previous Gmail entry is used for MOES (or the Mozaik entry if Gmail is empty), the Medle entry is retained, and the LMS entry is used for ESIS. Saving the vault writes the new credential-field names.

If Chrome or Edge reports that an extension is blocked by school policy, the organization's browser administrator must distribute/allow it through the browser management policy. Do not disable browser security controls.

## Updating the extension

Replace the extension folder with a reviewed release, then select **Reload** on the browser extensions page. A changed extension version or browser session may require unlocking the vault again.

## Supabase

The extension does not read or write Supabase login fields; credentials remain in the encrypted browser vault. The optional [schema migration](../backend-python/migrations/20261201_external_login_credentials.sql) adds nullable `teacher_profiles` columns for future test integration only. The [manual test-data script](../backend-python/scripts/fill_test_external_credentials.sql) writes the shared dummy password `123456` to teacher rows; run it only against an isolated test database, never production. Do not store real passwords in these fields, teacher records, or Auth metadata.
