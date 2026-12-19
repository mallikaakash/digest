<p align="center">
  <img src="website/assets/icon.svg" width="76" alt="">
</p>
<h1 align="center">Digest</h1>
<p align="center">Read, annotate, and search research papers offline.<br>Connect a model to ask questions across papers and check answers against the original pages.</p>
<p align="center">
  <a href="https://digest-paper-reader.vercel.app/#downloads"><strong>Download Digest</strong></a> ·
  <a href="https://digest-paper-reader.vercel.app/#tour">Take the tour</a> ·
  <a href="#your-first-paper">Get started</a>
</p>

![An illustrated paper with a diagram in the margin and a searchable notebook](website/assets/drawing.png)

## Install Digest

[Choose a desktop download](https://digest-paper-reader.vercel.app/#downloads) for your computer. The installer includes the PDF reader and local search. You can start reading without an account or API key.

| Platform | Installation |
| --- | --- |
| macOS | Check **About This Mac** for Apple silicon or Intel. Open the matching PKG and launch Digest from Applications. |
| Windows x64 | Run the EXE and open Digest from the Start menu. |
| Ubuntu 22.04+ or Debian 12+ (x64) | Open the DEB in your software installer and launch Digest from Applications. |

The Mac preview is unnotarized and macOS may block it. The Windows installer is unsigned and may trigger a SmartScreen warning.

Digest opens your library in your default browser. The app runs on your computer. On Windows and Linux, keep the launcher window open while you read.

## Your first paper

1. Open **Library → Add paper**. Upload a PDF or paste an arXiv link. Leave indexing on to search the text later.
2. Open the paper and select a passage. Highlight it, add a comment, or bookmark the page. Use **Canvas** to sketch a diagram beside the text.
3. Open **Notes** to return to a saved passage or edit an annotation. Your original PDF stays unchanged.
4. Search the library by title, arXiv ID, or words from an indexed passage. Image-only scans need OCR before you can select or search their text.

## Annotate and draw in the new reader

Digest 0.2 includes Excalidraw for page drawings and a research canvas shared across your local library.

- Drag across text and release to highlight, underline, strike through, copy, comment or ask a question. Click the passage again to change its colour. Click a comment pin to edit or resolve it.
- Press **N** and click to place a sticky note. Drag it to move it. Open **Notes** to search, filter, preview equations and Markdown, jump back to a passage or export your notes.
- Choose **Draw** or press **P** to write on the paper in Excalidraw. Press **T** for a text box. **Canvas** widens the margin. Choose **Done** to return to reading, then click an existing stroke to reopen its editing handles.
- To collect material from different papers, select text and choose **More actions → Send to research canvas**, or choose **Clip figure** and drag a rectangle. The research canvas is shared across your local library. Source links open the corresponding page.
- Export a drawing as PNG, SVG or editable Excalidraw. **Export annotated PDF** creates a separate copy with flattened markings and companion pages for comments or drawings extending past the paper.

## Study with a model

In **Settings**, choose OpenAI, OpenRouter, Anthropic, Ollama, LM Studio, or a custom OpenAI-compatible provider. Enter the model ID, base URL, and key as needed, then select **Save and test**. Local models run separately. Hosted providers may charge for requests, including the connection test.

- **Ask about a passage.** Select text and choose **Explain here** or **Ask about selection**. Open a citation to check the source page.
- **Compare papers.** Select two or three indexed papers in the library and choose **Compare**. Try asking which assumptions the papers share.
- **Check your understanding.** Open **Goals** to track what you want to learn, or **Quiz** to answer questions and review explanations.

## Privacy and offline use

Local PDFs, notes, drawings, and built-in word search work offline. Downloading a paper from arXiv requires internet access.

When you choose a hosted model, Digest sends your question and relevant passages to that provider. Search is configured separately. Keep **Built-in word search** to index locally. Remote embedding services receive paper text and search queries. Reindex existing papers after switching search models.

Digest stores saved API keys in an unencrypted file on your computer. Protect your user account and backups.

## Back up your library

Quit Digest before copying the entire library folder. It contains your papers, annotations, settings, and any saved keys.

| Platform | Library folder |
| --- | --- |
| macOS | `~/Library/Application Support/Digest` |
| Windows | `%LOCALAPPDATA%\Digest` |
| Linux | `~/.local/share/Digest` or `$XDG_DATA_HOME/Digest` |

## Run from source

With Git, Node.js 22.13+ and pnpm 9.15.4 installed, run the following commands.

```sh
git clone https://github.com/mallikaakash/digest.git
cd digest
pnpm install --frozen-lockfile
pnpm dev
```

Open [your local library](http://localhost:3000/library) or use the address printed in the terminal. Source installs store your library in `./data` by default. Set `DIGEST_DATA_DIR` to use a different folder.

[Report an issue](https://github.com/mallikaakash/digest/issues) · [Apache 2.0 license](LICENSE)
