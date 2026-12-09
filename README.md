<p align="center"><img src="apps/desktop/icons/icon.png" width="96" alt="Dekat logo"></p>

<h1 align="center">Dekat</h1>

<h3 align="center">Chat, share files, and make voice calls over WiFi/LAN</h3>

<p align="center">No server, no internet, no account. Everything stays on your devices.</p>

<p align="center">
  <a href="https://github.com/natsutamura/dekat/releases/latest/download/Dekat-setup.exe"><img src="https://img.shields.io/badge/Download_for_Windows-0078D4?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0iI2ZmZiI%2BPHBhdGggZD0iTTIgMmg5LjJ2OS4ySDJ6bTEwLjggMEgyMnY5LjJoLTkuMnpNMiAxMi44aDkuMlYyMkgyem0xMC44IDBIMjJWMjJoLTkuMnoiLz48L3N2Zz4=" height="34" alt="Download for Windows"></a>
  &nbsp;
  <a href="https://github.com/natsutamura/dekat/releases/latest/download/Dekat-x86_64.AppImage"><img src="https://img.shields.io/badge/Download_for_Linux-FCC624?style=for-the-badge&logo=linux&logoColor=black" height="34" alt="Download for Linux"></a>
</p>

<p align="center">
  <a href="https://github.com/natsutamura/dekat/releases/latest"><img src="https://img.shields.io/github/v/release/natsutamura/dekat?label=version&color=0A84FF" height="20" alt="Latest version"></a>
  <a href="https://github.com/natsutamura/dekat/releases"><img src="https://img.shields.io/github/downloads/natsutamura/dekat/total?label=downloads&color=0A84FF" height="20" alt="Total downloads"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555" height="20" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/built_with-Rust-555555?logo=rust" height="20" alt="Built with Rust">
</p>

<p align="center">
  <a href="#download--install"><b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="#features">Features</a>
  &nbsp;·&nbsp;
  <a href="#how-to-use">How to use</a>
  &nbsp;·&nbsp;
  <a href="#security">Security</a>
  &nbsp;·&nbsp;
  <a href="UPDATE.md">Changelog</a>
</p>

<p align="center"><img src="docs/screens/app-06-dark.png" width="880" alt="Dekat in dark mode: chat list, conversation, and online status"></p>

<p align="center"><sub>Free & open source &nbsp;·&nbsp; Windows 10/11 &nbsp;·&nbsp; Linux &nbsp;·&nbsp; No account needed</sub></p>

## Download & install

**Windows** — grab `Dekat-setup.exe` from the Releases page. The installer is per-user and doesn't need admin rights. If SmartScreen shows up, click **More info → Run anyway**. There's also an `.msi` for mass deployment. Requires WebView2; Windows 11 ships with it and Windows 10 usually has it too.

**Linux** — the easiest option is `Dekat-x86_64.AppImage`. There's also a `.deb` for Debian/Ubuntu and a tarball for Arch (`packaging/PKGBUILD`). Requires `libwebkit2gtk-4.1`.

**Updating** — open Settings → Check for updates. The internet is only used to check the version; chats still go over LAN.

## Features

- Private chats
- Group chats, including @mentions
- Reply to messages and react with emoji
- Send files, with drag & drop
- Voice calls, one-to-one and group
- Online, idle, and DND status (auto-idle)
- Dark and light theme
- Block contacts
- Notifications for new messages and incoming calls

## How to use

Open Dekat on devices connected to the same WiFi/LAN. Peers that are online show up under **On this network**. Click one to chat, or hit **+** to start a group.

The phone button in the top right starts a voice call. Right-click a chat to block a contact, delete the conversation, or clear the history. Press **Esc** to go back to the Home screen.

If devices can't find each other (common on office or campus WiFi), use **QR pairing** in Settings.

## Security

Connections use TLS 1.3 and peer identity is verified with Ed25519, so nobody can pretend to be another contact.

Still missing: TOFU pinning and per-message signatures. For sensitive conversations, avoid public networks.

## Notes

- **Windows**: allow Dekat through the firewall on first launch. If notifications only land in Action Center, turn off Focus Assist.
- **Linux**: requires WebKitGTK 4.1.
- **Android**: not available yet.
- **Office/campus WiFi**: usually blocks device-to-device traffic. If peers don't show up, try another network or QR pairing.

## Changelog

Version history and developer notes live in [UPDATE.md](UPDATE.md).
