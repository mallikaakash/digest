# Read figures, tables, equations and scanned pages

Digest supports two ways to use a local vision model. **Page · local vision** asks about the original rendered page, including image-only content. **Read visuals** extracts searchable descriptions and transcriptions across the document. Try a page question first to check the model against a result you know.

## Run locally from the repository

1. Install Node.js 22.13 or later, pnpm, curl and a recent [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases) with multimodal support. On macOS, Homebrew users can run `brew install llama.cpp`. Check that `llama-server --version` works. You can also set `LLAMA_SERVER` to its executable path.
2. Run `pnpm install --frozen-lockfile` and then `pnpm vision`. The first launch downloads about 2.95 GB from the official [Qwen3-VL 4B Instruct GGUF repository](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF). It uses the Q4_K_M language weights and Q8_0 vision projector. Both files are checked against pinned SHA-256 values before serving. If interrupted, run the same command again. Keep this terminal running.
3. In a second terminal run `pnpm dev`. Open Digest, import a PDF and choose **Index for AI**. In Chat switch **Paper** to **Page · local vision**. Ask a concrete question, such as “What are the units on both axes, and which series reaches its peak first?” Open the page citation to verify.
4. Expand **Figures, tables & equations** and choose **Read visuals** to process the document one page at a time. Pause after the current page or close the reader. Repeating the scan reuses completed pages. Choose **Paper** or **Research** for questions about multiple passages. Those modes use your configured chat model.
5. For fully local paper chat, configure the OpenAI-compatible provider in Settings with base URL `http://127.0.0.1:8091/v1`, model `digest-vision`, and a blank key. Leave search on ranked full-text search. Local page questions work independently of this setting.

The local server listens on loopback port 8091. Stop it with Ctrl+C. Model files live under `~/Library/Caches/Digest/models` on macOS or `~/.cache/digest` elsewhere. Override the cache root with `DIGEST_MODEL_DIR`. Weights and the inference runtime are separate downloads. This feature requires a build containing the visual reader changes.

## Data and accuracy

Page images are rendered on demand with a 1,680-pixel longest edge. Only the local server receives these images. Digest keeps the original text, page number and AI readings separately. A hosted chat provider may receive retrieved readings. Saved visual readings are included in a confirmed GitHub snapshot. OCR does not replace the PDF's selectable text layer.

Check small text, similar symbols, minus signs, chart scales and merged cells manually. The model can return a plausible but wrong reading. A page citation establishes provenance and lets you check the original. A completed scan means that each page was processed, including pages where the model found no visuals.

## Evaluating a replacement model

Serve a candidate through the same image-capable Chat Completions interface with the alias `digest-vision`. Use an isolated test library to avoid mixing the previous model's page cache with the candidate. Record the exact model revision and quantization. Split evaluation by paper, keeping pages from one paper together. Include diagrams, scanned text, multi-column layouts, small labels, equations, tables and questions with no answer on the page. Report exact cell and unit accuracy, citation page accuracy, unsupported answers, time per page and peak memory. Keep a separate held-out set for evaluation after distillation. Use only material you have rights to train on. Digest does not automatically collect training data.

### Quick local check

With the server running, use `pnpm vision:check`. It creates an image-only PDF in memory and checks a decimal, a latency with its unit, a bar-chart comparison and a missing value. This is a smoke test. It cannot establish accuracy on dense research papers.
