# Stack

A free, open-source launcher for macOS. Press a shortcut, search, and get it done: PDF and image tools, clipboard history, snippets, quicklinks, an emoji picker, a notepad-style calculator and developer utilities, all in one search box.

**Private by design.** No accounts, no analytics, no servers. Your clipboard history, snippets and documents never leave your Mac. Read the [Privacy Policy](https://shilpilabs.com/privacy).

## Features

- **PDF tools:** add or remove a password, merge, split, extract, delete and rotate pages, compress, extract text
- **Images:** convert formats, resize, adjust quality, images to PDF
- **Clipboard history:** text and images, search, preview, pin. Text that looks like a password or secret key is skipped by default
- **Snippets and quicklinks:** saved text with placeholders (`{date}`, `{clipboard}`, `{uuid}`…), saved sites, files and folders
- **Calculator:** percentages, units and dates, one calculation per line
- **Emoji and color pickers**, plus JSON, Base64, JWT, hash, UUID, regex, QR and other developer tools
- Global shortcut (default `⌃⇧Space`, changeable), menu-bar icon, themes and accent colors, launch at login

## Install

Requires macOS 10.13 or later.

1. Open the [latest release](https://github.com/shilpilabs/stack/releases/latest). The installers are listed under **Assets** at the bottom of the release page. Download the one for your Mac:
   - **`Stack-aarch64.dmg`:** Apple Silicon (M1 or later)
   - **`Stack-x64.dmg`:** Intel

   Not sure which you have? Click the Apple menu → **About This Mac**. If it says **Chip: Apple M…**, pick Apple Silicon. If it says **Processor: Intel…**, pick Intel.
2. Open the `.dmg` and drag **Stack** into **Applications**.
3. Follow **Opening Stack for the first time** below. You only do it once.

### Opening Stack for the first time

Stack is free software and is **not signed with a paid Apple Developer ID or notarized by Apple**, so macOS blocks it the first time. Nothing is wrong with the download. The source is in this repository and the release is built by the public [workflow](.github/workflows/release.yml).

1. Double-click **Stack** in Applications. macOS says it can't verify the app. Click **Done**.
2. Open **System Settings → Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to "Stack".
3. Enter your Mac password and confirm. From now on Stack opens like any other app.

On macOS 14 or earlier you can instead right-click (or Control-click) Stack and choose **Open**.

**Prefer Terminal, or macOS says Stack is “damaged”?** It isn't. That is how macOS words a missing Apple signature. Remove the quarantine flag macOS puts on downloads, then open Stack normally:

```sh
xattr -dr com.apple.quarantine /Applications/Stack.app
```

Don't want to trust a download? [Build it from source](#build-from-source) on your own Mac and there is no warning.

## Using Stack

- Press `⌃⇧Space` anywhere to open it. Change the shortcut in **Settings → General** (`⌘,`).
- Type to search, `↵` to open a tool, `esc` to go back or hide.
- Stack lives in the menu bar. Turn on **Launch at login** or **Show in Dock** in Settings if you want them.

Your data is stored in `~/Library/Application Support/com.toolbox.app` (clipboard history, snippets, quicklinks, settings). Delete that folder to remove everything.

## Build from source

You need [Node.js 22+](https://nodejs.org), [Rust](https://rustup.rs) and the Xcode command-line tools (`xcode-select --install`).

```sh
git clone https://github.com/shilpilabs/stack.git
cd stack
npm ci
npm run tauri dev      # run in development
npm run tauri build    # build Stack.app and the .dmg
```

The built app is in `src-tauri/target/release/bundle/`. Built with [Tauri 2](https://tauri.app), Rust, React, Tailwind and shadcn/ui.

## Releasing

1. Bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`.
3. The **Release** workflow builds Apple Silicon and Intel installers and attaches them to a draft release. Review the draft and publish it.

Stack updates itself from the latest published release (it fetches `latest.json` from GitHub). Updates are signed with a Tauri updater key, which is separate from Apple signing: add the private key as the repository secret `TAURI_SIGNING_PRIVATE_KEY` (Settings → Secrets and variables → Actions). Keep the key safe; without it you can't ship updates to existing installs.

## License

[MIT](LICENSE) © 2026
