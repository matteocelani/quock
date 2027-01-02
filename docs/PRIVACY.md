# Privacy Policy — Quock

**Effective date**: 2027-01-01
**Version**: 0.7 (alpha)
**Document language**: English (controlling).

> [!IMPORTANT]
> **Quock is an unofficial third-party client for [Ollama Cloud](https://ollama.com).** It is not affiliated with, endorsed by, or sponsored by Ollama, Inc. This policy describes how **Quock the app** handles Your data on Your device. The Ollama Cloud service that Quock talks to is governed separately by [Ollama's own Privacy Policy](https://ollama.com/privacy).

> [!NOTE]
> This document is the maintainer's good-faith disclosure based on the technical reality of the app. It has not been reviewed by counsel. Before any commercial release or scaled distribution, qualified legal review is recommended.

---

## TL;DR

- **There is no Quock server.** The Author does not operate any backend infrastructure that receives, stores, or processes Your personal data.
- **All Your conversations stay on Your device** (an SQLite database in Quock's own folder on Your iPhone, iPad, Android device or Mac). Your own backups, such as iCloud Backup or, on a Mac, Time Machine, if they are on, also include Your chats, remembered facts, preferences and account details.
- **The only data that leaves Your device is what You actively send, with the context it needs, plus the on-device model registry requests described below.** Each message travels with the earlier turns of that chat and, while memory is on, the facts Quock remembers about You. It goes directly to Ollama Cloud over an HTTPS connection, signed with a per-device cryptographic key.
- **Memory (Your choice).** You choose on the consent screen, where the memory switch starts off unless an earlier agreement of Yours is still in place. If You agreed in an earlier version, memory keeps its current setting, which is on if You never changed it, until You change it there or in **Settings → Memory**. With memory on, Quock can remember a short list of lasting facts You share (such as Your name, Your job or how You like answers) so later chats don't start from zero. The facts are stored on Your device and travel to Ollama Cloud with every message You send to a cloud model while memory is on; on-device models read them on the device (all but Qwen 3.5 0.8b and LFM3 1.7b, which are never given them). Turning memory off in **Settings → Memory** stops using them but keeps them; You can see, edit and forget each one there, and **Delete All Data deletes them**.
- **On-device models stay on Your device.** Where You choose a small model that runs on the device itself, the conversation with it is not sent anywhere while the chat stays on that model (switching the chat to a cloud model sends its earlier turns to Ollama Cloud, like any cloud chat). Quock downloads the model file from Ollama's registry (`registry.ollama.ai`) and the download host it redirects to, with requests that carry no message, and from then on the model runs offline. On Apple devices the list of downloadable models is built into Quock, and that registry is asked about one model when You tap it to download; on Android, opening the list asks that registry which curated models exist. An unfinished download may carry on without another tap: when Quock next opens, unless You paused it, or when space frees up after the storage was full. Each time, the registry is asked about that model again.
- **On a Mac, replies come from the Ollama installed there.** Messages to models on Your Mac stay on it. A cloud model or a web search goes to Ollama Cloud, through that Ollama and its account, and only after You agree on the consent screen. Section 2.1 has the details and what differs from the iPhone, iPad and Android app.
- **We don't track You.** No analytics, no advertising, no crash reporters, no profiling for advertising or analytics. The only picture of You that Quock keeps is the remembered facts above, stored on Your device and used solely to shape the AI's replies to You. Today Quock makes zero outbound calls other than requests to Ollama on Your behalf, including the on-device model lookups and downloads described above, which go to Ollama's registry and the download host it redirects to.
- Ollama, Inc. is a separate data controller for whatever they do server-side. **Read [Ollama's Privacy Policy](https://ollama.com/privacy)** for the cloud-side picture.

---

## 1. Who is the Data Controller?

For the narrow set of activities Quock performs:

- **Matteo Celani** (the "Author"), acting in a non-professional, open-source-maintainer capacity, is the data controller for the **decision** to route Your messages from Your device to Ollama Cloud. The Author does not, however, retain or process those messages — the decision is encoded in software that runs locally and forwards data outbound.
- **Ollama, Inc.**, located in the United States, is the independent data controller (and/or processor on behalf of its own users) for everything that happens server-side once Your message reaches Ollama Cloud.

If You have questions about Quock's role specifically, contact the Author by opening an issue on the repository (see Section 11). Questions about what Ollama does with Your data must be directed to Ollama at [`hello@ollama.com`](mailto:hello@ollama.com).

## 2. What categories of personal data does Quock process?

The honest answer is *almost none*. The categories below are the complete list. They are processed **on Your device** and, except where explicitly noted, are never transmitted anywhere.

| Data | Where it lives | Why | Sent to Ollama? | Sent to Author? |
|---|---|---|---|---|
| **Ed25519 device keypair** (public + secret) | `expo-secure-store` (iOS Keychain / Android Keystore), on-device | To authenticate Your requests to Ollama Cloud without passwords | Public key only, during request signing | Never |
| **Chat history** (messages, attachments) | Local SQLite database, on-device | To let You scroll past conversations | Not as a database — but each send replays the earlier turns from it, so their text and attachments travel again | Never |
| **Text read from a document** (its PDF text layer, or on-device OCR when it has none) | Local SQLite, beside the attachment | To let the model read a document You attached | Yes — and replayed with every later message in that chat. On a vision-capable model the rendered pages travel as images too, within a byte budget | Never |
| **Remembered facts** (memory: short facts about You that the AI chose to keep, such as Your name, preferences or ongoing projects, each one sentence with the date it was saved) | Local SQLite, on-device, kept separately for each Ollama account | So the AI can tailor its replies across chats without You repeating Yourself | Yes, while memory is on: every remembered fact travels with every message You send to a cloud model, in every chat, marked as notes about You and not as instructions. While memory is off, none are sent | Never |
| **App preferences** (theme, default model, haptics, memory on/off, answer notifications on/off) | MMKV, on-device | To remember Your settings | No | Never |
| **Answer-ready notification** (the chat's title and the first line of the answer, plus the internal ids of that chat and answer so a tap opens it; iOS only, off until You turn it on) | iOS Notification Center, on-device | To tell You an answer finished while Quock was in the background | No — Quock posts it on Your device; it never passes through Apple's push service or any server | Never |
| **The message You're currently sending** | RAM, then HTTPS body to Ollama | To get an AI response | **Yes — that's the point** | Never |
| **An on-device model** (the downloaded model file, when You choose to install one) | App storage on Your device, removable in the model picker | To run a small model without a connection | Checking a model before its download (on Android, listing the models) and downloading it are requests to `registry.ollama.ai`; no message, chat or fact is part of it, and a chat held with that model is not sent to Ollama unless You later switch that chat to a cloud model | Never |
| **Names of downloaded on-device models** (each model downloaded on this device, even after You remove it) | MMKV, on-device | To know that a chat used an on-device model after You remove that model, so its next message does not go to a cloud model of the same name | No, the list stays on Your device | Never |
| **The AI response** | RAM, then SQLite once committed | To show You the answer and let You scroll back | No (Ollama already has it; Quock receives, does not echo) | Never |
| **Account id, email, name, picture address and plan** (returned by `/api/me`) | RAM + MMKV, on-device (cached until You sign out) | To show You who is signed in, and to open Quock without waiting for the network | Already known by Ollama (You created the account with them) | Never |

Reading a document happens entirely on Your device: its text layer is parsed locally, and OCR runs locally when there is no text layer. What travels is the result, as message content, on the terms in the table above.

Memory works the same way: the AI proposes a fact while it answers, and Quock decides on Your device whether to keep it. A fact can come only from what You write: Quock refuses to save one in any chat where the AI has read a web page or search result, and in any chat that contains an attached file or image, because every later message in that chat carries that text along again; so text You did not write cannot plant a fact about You. The list is small; when it is full, the oldest fact makes room for the newest. To see, edit or forget what is remembered, open **Settings → Memory**. You can also ask the AI to forget a fact, with memory on, in a chat with no attachments and no web results, on a model that supports tools; Delete All Data always deletes every fact. Turning memory off stops facts being saved or sent but does not delete them, and turning it back on brings them back.

The answer-ready notification is off until You turn it on in **Settings → Chat**, which also asks iOS for its notification permission; nothing is processed for it before then. It is not a new category of processing within the meaning of Section 10: it carries only the title and the first line of an answer already in Your chat history, plus their internal ids, so it is a short-lived view of data listed above. It is never sent to any server (iOS may show it on Your paired Apple Watch or Mac, as it does any notification), and it adds no recipient and no new lawful basis (it rests on legitimate interest, as chat history and memory do; see Section 3). It shows the chat's title and the first line of the answer (never the model name), so that text can appear on Your lock screen; iOS Settings → Notifications → Quock → Show Previews decides whether it does while Your device is locked. Text You type into **Reply** on the notification is sent to that chat as if You had typed it in Quock, and is processed like any other message. A delivered notification stays in Notification Center until You open or dismiss it, use Clear chats or Delete All Data, or uninstall Quock.

Quock collects **no** advertising identifier, **no** crash reporting telemetry (today; see Section 8 on potential future inclusions), **no** behavioral analytics, **no** location data, **no** contacts, **no** photos beyond what You explicitly attach to a single message.

### 2.1 Quock for Mac

The Mac app works with **Ollama**, a separate app that You install Yourself and that Quock did not make. Everything in this policy applies to the Mac app too, with these differences:

- **Models on Your Mac.** Quock hands Your message, the earlier turns of that chat, its attachments and, while memory is on, Your remembered facts to the Ollama running on the same Mac. Ollama answers there, and none of it leaves the Mac. Apple Intelligence, where You choose it, is macOS's own model and also answers on the Mac.
- **Cloud models.** The same content goes to **Ollama Cloud**. Quock passes it to the Ollama on Your Mac, which sends it over HTTPS with the account signed in to Ollama, not with a key of Quock's. Where You signed in to Ollama Cloud from Quock instead, which it offers when no Ollama answers, requests go straight to `https://ollama.com`, signed with Quock's own key for that Mac, as on iPhone. Quock never moves from one to the other without asking You.
- **Web search.** The words of a search, and the address of a page the AI opens, go to Ollama's servers **even when the model runs on Your Mac**, because Ollama's service does the searching. On a chat with a model on Your Mac, search is off until You turn it on. What comes back is read by the model on the Mac.
- **Your choice.** Nothing above is sent to Ollama Cloud before You choose **Agree** on the consent screen. If You choose **Use This Mac Only**, cloud models and web search stay closed, no message, attachment, remembered fact or search leaves the Mac, and models on the Mac keep working. Quock asks again only when You want a cloud model or a web search, or when the wording of the consent changes.
- **Account.** To show who is signed in, Quock asks the Ollama on Your Mac, which checks with `ollama.com`; without Ollama, Quock asks `ollama.com` itself. That request carries no message, chat or fact, and it happens whatever You chose on the consent screen. Quock keeps the account's id on the Mac, so Your chats stay listed when nobody is signed in. Signing in or out from Quock signs the Ollama app and the `ollama` command in or out too.
- **Models and their lists.** When You download a model, Ollama downloads it from its registry; Quock only tells it the name. The list of cloud models is read from `https://ollama.com`, only after You agreed.
- **Where Your data lives.** Chats, remembered facts, preferences and a message You have not sent yet are in Quock's own folder on Your Mac, and in Your Time Machine backup if You use one. Clearing chats and Delete All Data work as described below and never touch Ollama, its models or its account. Moving Quock to the Trash does not erase that folder, whatever Sections 5 and 6 say about uninstalling. Use **Delete All Data** first: it erases the chats, the remembered facts and, if Quock ever signed in by itself, its own key and account record. Preferences stay until You delete the folder `~/Library/Containers/com.matteocelani.quock`.

What the Ollama app itself keeps or sends is up to Ollama; see [Ollama's Privacy Policy](https://ollama.com/privacy).

## 3. Legal basis for processing (GDPR Art. 6)

For users in the European Economic Area, the United Kingdom, Switzerland, and other GDPR-aligned jurisdictions, the Author processes the limited data described in Section 2 on the following bases:

- **Performance of a contract (Art. 6(1)(b) GDPR)** — sending Your message to Ollama is necessary to deliver the service You requested by tapping "send". Asking the model registry for an on-device model, and downloading it, is likewise necessary to deliver the model You chose.
- **Legitimate interest (Art. 6(1)(f) GDPR)** — storing Your chat history on Your device serves Your interest in having a usable chat app. The processing is local, has no recipient outside Your device, and a balancing test against Your fundamental rights and freedoms favours the processing.
- **Legitimate interest (Art. 6(1)(f) GDPR), for memory** — keeping a few remembered facts about You serves Your interest in an assistant that does not make You repeat Yourself. The facts are stored on Your device, their only recipient is Ollama (which already received the messages they came from), and You can object at any time by turning memory off. A balancing test favours the processing.
- **Legitimate interest (Art. 6(1)(f) GDPR), for the answer-ready notification** — telling You on Your device that an answer finished serves Your interest in not waiting with Quock open. It is never sent to any server, shows only the title and first line of an answer You already have, and You can object at any time by turning it off in **Settings → Chat** or in iOS Settings. A balancing test favours the processing. The iOS notification permission is a system setting, not consent under this Section.
- **Consent (Art. 6(1)(a) GDPR)** — to the extent any future telemetry or analytics is introduced, it will be opt-in only and require Your explicit, informed, freely-given, withdrawable consent. None is collected today.

## 4. Where does data go?

| Recipient | What | How | Where in the world |
|---|---|---|---|
| **Ollama, Inc.** | The message You send (text + any attached image/file), the earlier turns of that chat, and, while memory is on, the facts Quock remembers about You | Direct HTTPS POST from Your device to `https://ollama.com/api/chat`, signed with Your device public key | United States — Ollama's infrastructure |
| **Ollama, Inc.** (model registry) | The name of the on-device model You choose to download (on Android, also the names of Quock's curated on-device models, to see which are available); no message, chat or remembered fact | Unsigned, unauthenticated HTTPS requests from Your device to `https://registry.ollama.ai` and the download host it redirects model files to, when You choose an on-device model to download (on Android, also when You open the list of them); an unfinished download keeps running in the background (on iOS it may relaunch Quock when it completes; on Android the system download manager runs it and shows its own notification), and Quock may ask about that model again when it next opens or when storage space frees up, to carry on a download You did not pause. These hosts see Your IP address | United States — Ollama's infrastructure |
| **Ollama, Inc.** (from a Mac) | With a cloud model: the message, its attachments, the earlier turns of that chat and, while memory is on, the remembered facts. With web search, on any model: the words searched for and the pages opened. Nothing for a model on the Mac without web search | HTTPS, sent by the Ollama installed on that Mac with its own account, or by Quock directly where You signed in from Quock instead (see Section 2.1) | United States — Ollama's infrastructure |
| **Apple / Google** | Platform-level telemetry that the OS collects for **all** apps (e.g. App Store usage stats, crash counts if You haven't disabled them in Settings) | Out of Quock's control | According to each platform's policy |
| **Author** | Nothing | — | — |

**International transfers (EU → US):** because Ollama is a US company, sending Your message to Ollama Cloud is a transfer of personal data to a third country under Article 44 GDPR. The legal basis for that transfer is Ollama's own framework (You established a direct contractual relationship with Ollama when You created Your Ollama account). The Author facilitates the transmission but is not the importer of the data. **Read Ollama's privacy policy** for transfer-mechanism details (typically Standard Contractual Clauses adopted by the European Commission and/or the EU–U.S. Data Privacy Framework).

## 5. Retention

- **On Your device**: chats, as long as You keep Quock installed and have not used the "Clear chats" action in Settings. Remembered facts, until the oldest makes room for a newer one, until You forget one (in **Settings → Memory**, or by asking the AI; see Section 2 for when it can), or until You use **Delete All Data** (**Settings → Privacy & data → AI data sharing**); clearing chats, signing out, or turning memory off keeps them. Downloaded on-device models stay until You remove them in the model picker or uninstall Quock; clearing chats, Delete All Data and signing out do not remove them. The names of models once downloaded stay until You uninstall Quock, even after You remove the models or use Delete All Data. Uninstalling Quock removes the SQLite database (remembered facts included), the MMKV preferences and model names, and the Ed25519 keypair from Your device permanently. Your account's id, email, name, picture address and plan, until You sign out or Ollama ends the session. The instructions You wrote for text actions, until You change or reset them, use Delete All Data, or uninstall Quock. A delivered answer-ready notification, until You open or dismiss it, use Clear chats or Delete All Data, or uninstall Quock.
- **Server-side**: not applicable. The Author retains nothing.
- **At Ollama**: governed by Ollama's policy.

## 6. Your rights

Under GDPR (EU/EEA), UK GDPR, the Italian *Codice Privacy* (D.Lgs. 196/2003 as amended), the French *Loi Informatique et Libertés*, the California Consumer Privacy Act / CPRA, and other comparable regimes, You have rights including:

- **Access** — the right to know what data the Author processes about You. **Answer: nothing on the Author's side.** The facts Quock remembers stay on Your device; see them in **Settings → Memory**, or, with memory on, ask the AI what it remembers about You (two on-device models, Qwen 3.5 0.8b and LFM3 1.7b, are never given them).
- **Rectification** — the right to correct inaccurate data. **The Author holds none.** Adjust profile data with Ollama; Your local chat history is editable on-device (delete + retry / regenerate). To correct a wrong remembered fact, edit it in **Settings → Memory**, or tell the AI, which can forget the fact and save the correct one; Delete All Data always deletes every fact.
- **Erasure ("right to be forgotten")** — the right to deletion. **Uninstall the app** (immediate, complete, irreversible); use **Settings → Clear chats** for a softer erasure that keeps Your preferences and remembered facts; or **Delete All Data** (**Settings → Privacy & data → AI data sharing**), which deletes every chat, remembered fact and custom instruction on the device and signs You out. To remove a single remembered fact, forget it in **Settings → Memory**, or ask the AI (see Section 2 for when it can). Clearing chats and Delete All Data also remove the answer-ready notifications already delivered for the chats they delete. Downloaded on-device models are removed in the model picker, not by clearing chats or Delete All Data; the names of models once downloaded are removed only by uninstalling. For data Ollama holds, contact Ollama.
- **Restriction** — the right to limit processing. **The Author processes none, so there is nothing to restrict.** You may limit what Ollama does only through Ollama.
- **Portability** — the right to receive Your data in a structured machine-readable format. **Quock's chat history lives in a standard SQLite file** on Your device; You can extract it via iOS / Android backup tooling. The Author does not currently provide an in-app export; if You need one, please open an issue.
- **Objection** — the right to object to processing based on legitimate interest. **You can object by uninstalling**, or to memory alone by turning it off in **Settings → Memory**, or to the answer-ready notification in **Settings → Chat**. No automated decision-making with legal or similarly significant effects is performed by Quock.
- **Withdraw consent** — for any future consent-based processing You may have opted into. **None today.**
- **Lodge a complaint** with Your national supervisory authority. For Italy: [Garante per la protezione dei dati personali](https://www.garanteprivacy.it/). For France: [CNIL](https://www.cnil.fr/). For the UK: [ICO](https://ico.org.uk/). For other EU member states: the [EDPB list](https://edpb.europa.eu/about-edpb/about-edpb/members_en). For California residents: the [California Attorney General](https://oag.ca.gov/privacy).

To exercise any right against the Author, contact us as described in Section 11. Because we hold essentially nothing about You, most rights resolve instantly (we have no records to access, rectify, or erase). Rights against Ollama must be exercised through Ollama directly.

## 7. Children

Quock is not intended for use by children below the minimum age set in Section 2 of the [Terms of Service](./TERMS.md). The Author does not knowingly collect personal data from children. If You believe a child has used Quock against these rules, please open an issue and we will assist with deletion to the extent any data is involved.

## 8. Analytics, crash reporting, advertising — none today, opt-in only if ever

As of the effective date above, Quock contains:

- **No analytics SDK** (no Firebase, Amplitude, PostHog, Mixpanel, Segment, Plausible, etc.).
- **No crash reporter** (no Sentry, no Crashlytics, no Bugsnag, no native crash uploader configured by the Author).
- **No advertising network**.
- **No marketing or attribution SDK**.
- **No third-party tracker** beyond OS-level platform telemetry that Apple / Google may collect for all apps independently of the Author.

If a future release of Quock introduces any of the above, the addition will be:

1. Documented in this file and in the relevant release notes.
2. **Opt-in by default** (never opt-out), with a clear in-app explanation of what is collected and why.
3. Withdrawable at any time without penalty or loss of functionality.

## 9. Security

The Author follows reasonable security practices for the limited surface Quock owns:

- The Ed25519 secret key never leaves the device's hardware-backed secure element (`expo-secure-store` → the Keychain on iOS and macOS / Android Keystore).
- All requests to Ollama Cloud are signed, by Quock or by the Ollama on Your Mac (Section 2.1), and transmitted over TLS 1.2+ (HTTPS).
- No password is ever stored or transmitted by Quock.
- The source code is open and publicly auditable at [`github.com/matteocelani/quock`](https://github.com/matteocelani/quock); security issues can be reported by opening an issue tagged `security`.

Despite these measures, no software is perfectly secure. **You acknowledge that no system can guarantee absolute security**, and that compromise of Your device, Your Ollama account, or the underlying OS may expose data outside the Author's control.

## 10. Changes to this Policy

The Author may revise this Policy at any time. Material revisions take effect on the next release of Quock that bundles them, or on the effective date specified at the top of this file — whichever is later.

Because this file lives in the project's Git repository, every revision is publicly visible in `git log docs/PRIVACY.md`. Where revisions are material (i.e. they enable a new category of processing, a new recipient, or a new lawful basis), the Author will additionally surface a clear in-app notice on the first launch following the change.

## 11. Contact

- For privacy questions related to **Quock the app**: open an issue at [`github.com/matteocelani/quock/issues`](https://github.com/matteocelani/quock/issues) tagged `privacy`, or email the address listed in the repository's most recent maintainer commit.
- For privacy questions related to **Ollama Cloud**: contact Ollama, Inc. at [`hello@ollama.com`](mailto:hello@ollama.com) and consult [Ollama's Privacy Policy](https://ollama.com/privacy).
- For privacy questions related to **the underlying platform**: contact [Apple](https://www.apple.com/legal/privacy/) or [Google](https://policies.google.com/privacy) directly.
