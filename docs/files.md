# Files: opening, checksums, your own check and storage

What Supportium always checks is in [SECURITY.md](../SECURITY.md#files-that-people-send). The rest is here.

## Open a file

Press a file in a chat, and it opens in the dashboard: pictures, PDF, Word, Excel, PowerPoint, tables, text and voice messages. Go to the next one with the arrow keys, zoom with `+` and `-`, and close it with Esc. **Details** says who sent it, when, and its checksum.

- **Nothing in a file runs.** PDF files are drawn by [PDF.js](https://mozilla.github.io/pdf.js/), without scripts and forms. Of Word, Excel and PowerPoint files you see the words and tables, not the layout
- **The file stays between you and your server.** No other service sees it when you open it

## Checksums

Every file gets a checksum (SHA-256) when it is checked. Supportium compares it each time someone opens the file. A file that was changed or swapped on your server or in your storage stays closed, and you are told.

- **Check all files** in **Settings**, **Files and safety** looks at every one, such as after you moved to another server. Files from before 1.8 get their checksum there, or when they are first opened
- **Block this file,** in its details, closes it for everyone. Nobody can send it again, whatever they call it
- **Paste a checksum** that someone warned you about, and that file is blocked before anyone sends it
- Documents and text files have a link that looks their checksum up at VirusTotal. Only the checksum goes there, and only when you press it

A photo is saved as a clean copy, so its checksum is that of the copy. Blocking a photo also remembers the one that was sent.

## Check files with an API of your own

Do you already have a service that checks files, or a rule of your own? Connect it in **Settings**, **Files and safety**, under **How files are checked**. Every file then needs its yes, after the built-in checks and the virus scanner.

Supportium sends each file as a `POST` to your address and waits up to 30 seconds:

```http
POST /file
Authorization: Bearer your-key
Content-Type: image/png
X-File-Name: photo.png

(the file)
```

Answer with JSON. Only a plain `true` lets a file through:

```json
{ "clean": true }
```

```json
{ "clean": false, "found": "what it is" }
```

The visitor hears that the file was stopped. What you `found` is for you, in the list of stopped files.

- **Another shape:** choose **In a form** when your service takes files that way, and name the field. The key can go in any header, such as `X-API-Key`
- **Ready to pick:** Cloudmersive, with only a key to paste. Answers with a `status` of `clean` or `infected` are understood too
- **When you connect it,** Supportium sends a white dot and a harmless test virus. A service that stops the test virus counts as a virus scanner, so PDF and Office files can be sent
- **Clean copies only.** A photo goes there without where it was taken
- **When it doesn't answer,** no file gets through until it does

> Whoever runs that service gets every file that people send you. Say so in your privacy notice.

## What visitors agreed to

Nobody sees a visitor's screen without their yes. A bot that wants to look asks first, and so do you: type `/screen` in their chat. The visitor sees the exact picture before it goes out, and presses **Share** or **No thanks**.

Each answer is written down in the chat and in **Settings**, **Files and safety**: who was asked, by whom, when, on which page, and what they said. Screenshots that visitors took and sent themselves are there too. You can save all of it as a table.

When a chat is deleted, its pictures go too. The record then keeps what was answered and when, without the visitor's name.

## Keep files in storage of your own

Files lie on your server, encrypted. You can keep them in storage of your own instead: Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, MinIO, or anything else that speaks S3. That helps when the server has little room, or starts fresh with every update.

1. Make a private bucket at the service, and a key that may read, write and delete in it.
2. In **Settings**, **Files and safety**, under **Where files are kept**, pick the service.
3. Fill in the address, the bucket and the key, and press **Try it and connect**. Supportium writes a small test file, reads it and deletes it again.

New files go there from then on. **Move the others there too** takes the older ones along, and **Bring all files back** does the opposite.

- **Encrypted first.** Each file is encrypted on your server before it leaves. Only your Supportium can open it, so keep [your secret](../SECURITY.md) with your backups
- **Only through your Supportium.** The bucket stays private, and nobody gets a link to it
- **Deleted with its chat,** in the storage too
- **When the storage doesn't answer,** a new file waits on your server, so no visitor loses it. Move it later
