# Final BLOCKED-22 execution matrix

- **Main SHA:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Generated:** 2026-12-12T15:38:08Z
- **PASS:** 0
- **FAIL:** 0
- **EXTERNAL_INPUT_REQUIRED:** 22
- **CLOSED claimed this cycle:** 0

| ID | Title | Result | Owner input (short) |
|----|-------|--------|---------------------|
| 50 | Genspark d71b1235 backup patch review | EXTERNAL_INPUT_REQUIRED | Full Genspark commit SHA or PR URL from original delivery channel. |
| 75 | Key custody/escrow | EXTERNAL_INPUT_REQUIRED | Name of key owner + emergency unlock assignee + authorization to run witnessed r |
| 84 | Host reboot persistence | EXTERNAL_INPUT_REQUIRED | SSH access to durable Linux/VM running self-hosted stack. |
| 97 | Image upgrade/rollback | EXTERNAL_INPUT_REQUIRED | Durable host with two image tags and operator window. |
| 98 | Image digests pin to commit | EXTERNAL_INPUT_REQUIRED | Access to production/self-hosted runtime to read image digest + authorized secur |
| 99 | Run after non-critical external outage | EXTERNAL_INPUT_REQUIRED | Identify non-critical integration + authorization to disable it temporarily in a |
| 100 | Portability matrix between hosts | EXTERNAL_INPUT_REQUIRED | Two distinct Linux hosts (or VMs) with install rights. |
| 179 | Alerts to real channel | EXTERNAL_INPUT_REQUIRED | Approved webhook/email/Telegram/Slack destination + permission to send test aler |
| 205 | Neon preview acceptance final commit | EXTERNAL_INPUT_REQUIRED | Migrations + HTTP acceptance PASS on main e90accc6 (run 48996169728); owner must approve inventory run 48996204805 and accept evidence. |
| 206 | Neon PITR if in hosted scope | EXTERNAL_INPUT_REQUIRED | Neon project with PITR retention + org_id + restore authorization. |
| 118 | Two devices two tenants sync | EXTERNAL_INPUT_REQUIRED | Two Android/iOS devices + two test accounts/orgs. |
| 119 | Network loss mid-send | EXTERNAL_INPUT_REQUIRED | Device + ability to toggle airplane mode during instrumented send. |
| 125 | A11y keyboard screen readers | EXTERNAL_INPUT_REQUIRED | Android with TalkBack + iOS with VoiceOver + test script sign-off. |
| 126 | Android signed release artifact | EXTERNAL_INPUT_REQUIRED | Owner Android release keystore in GitHub Environment secret + permission to run  |
| 127 | Android install upgrade real device | EXTERNAL_INPUT_REQUIRED | Physical Android device + two signed builds (N-1 and N). |
| 128 | iOS signing plan real device | EXTERNAL_INPUT_REQUIRED | Apple Developer account, certificates/profiles, physical iOS device (or formal s |
| 129 | Camera/location/storage permissions | EXTERNAL_INPUT_REQUIRED | Physical device(s) for permission matrix. |
| 130 | Slow device weak network | EXTERNAL_INPUT_REQUIRED | Low-end device + network throttle tool + measurement sheet. |
| 223 | Self-hosted fresh install acceptance | EXTERNAL_INPUT_REQUIRED | Clean Linux host with Docker 24+ and permission to run install.sh. |
| 232 | Buyer env acceptance | EXTERNAL_INPUT_REQUIRED | Buyer environment access + authorized buyer signatory. |
| 235 | Hardware min/recommended measured | EXTERNAL_INPUT_REQUIRED | Instrumented host + approved load profile. |
| 242 | Final independent review not CI-only | EXTERNAL_INPUT_REQUIRED | Named independent reviewer + signed report delivery path. |

## Consolidated owner request list
- **#50:** Full Genspark commit SHA or PR URL from original delivery channel.
- **#75:** Name of key owner + emergency unlock assignee + authorization to run witnessed recovery drill.
- **#84:** SSH access to durable Linux/VM running self-hosted stack.
- **#97:** Durable host with two image tags and operator window.
- **#98:** Access to production/self-hosted runtime to read image digest + authorized secure-release artifact for same commit.
- **#99:** Identify non-critical integration + authorization to disable it temporarily in a non-production or approved window.
- **#100:** Two distinct Linux hosts (or VMs) with install rights.
- **#179:** Approved webhook/email/Telegram/Slack destination + permission to send test alert.
- **#205:** Approve read-only inventory run 48996204805 in GitHub Actions, then accept this evidence in writing. (Item re-tested on main `e90accc6a09f112228ac1aab63cde02c80ff65a9`; see ITEM_205.md.)
- **#206:** Neon project with PITR retention + org_id + restore authorization.
- **#118:** Two Android/iOS devices + two test accounts/orgs.
- **#119:** Device + ability to toggle airplane mode during instrumented send.
- **#125:** Android with TalkBack + iOS with VoiceOver + test script sign-off.
- **#126:** Owner Android release keystore in GitHub Environment secret + permission to run commercial release workflow.
- **#127:** Physical Android device + two signed builds (N-1 and N).
- **#128:** Apple Developer account, certificates/profiles, physical iOS device (or formal scope exclusion signed by owner).
- **#129:** Physical device(s) for permission matrix.
- **#130:** Low-end device + network throttle tool + measurement sheet.
- **#223:** Clean Linux host with Docker 24+ and permission to run install.sh.
- **#232:** Buyer environment access + authorized buyer signatory.
- **#235:** Instrumented host + approved load profile.
- **#242:** Named independent reviewer + signed report delivery path.

## Ledger policy applied
Ledger statuses remain BLOCKED until each owner input is supplied and a re-test on the then-current main SHA produces PASS evidence.
