# Reading and restoring an indexed paper

## Start locally

Use **Library → Add paper** and leave indexing enabled. For an older entry, choose **Reindex** to process the existing local file. This keeps annotations and avoids silently replacing a paper with a different revision.

- New arXiv and Hugging Face imports pin the revision reported by arXiv. Digest tries TeX, HTML and finally PDF. The TeX reader follows local includes in memory, keeps equations and references as source, and never compiles a submission. It supports plain, gzip and regular tar files. Unsupported archive entries trigger fallback. Complex macros, missing assets and nested layouts can affect coverage.
- A DOI resolves through the publisher. Digest extracts text from public HTML, article XML or a PDF. Access restrictions, JavaScript-only pages and truncated responses can prevent complete capture. Save a page as HTML or print it to PDF and upload it when needed. Digest does not log in to the publisher.
- Uploaded PDFs use selectable text, page locations and approximate text bounds. Column ordering is heuristic. Choose **Read source → View PDF excerpt** to render and save a local PNG around a uniquely located passage. Crops around captions are approximate. Check tables and diagrams against the original. The source reader shows text, captions and math. PDF annotation, figure clipping and optional local visual reading remain available with a PDF.

Search uses SQLite full-text search by default. Configured embeddings are separate and can send text outside this device. No model is installed automatically.

## Analyze with the configured provider

Choose **Settings**, configure a chat model and open **Chat → Analyze the paper**. Check the endpoint, estimated source tokens and number of calls. Choose **Build paper guide** or explicitly accept partial coverage. This sends text and source labels, including any bibliography present in the index. Images and personal notes are excluded. The estimate covers source text only. Context, synthesis, review and model output add usage. Provider limits and billing still apply.

Digest groups ordered blocks into approximately 24,000 serialized characters per batch, supplies neighboring and linked context, then merges findings in pairs. The final review receives original passages. A run is capped at 81 calls. Context windows and tokenization vary across providers. A smaller model may reject a request or return invalid JSON. Retry with the same settings to reuse completed steps. The last successful guide stays visible during a replacement.

Choose a location under a finding to highlight its exact quote. Author limitations and reviewer questions are separate. Source membership, exact substrings, numbers, common units and some comparison directions are checked locally. Model review can still miss an error. Coverage means that text was submitted, not that every claim was proven. Chat uses matching findings to retrieve original passages across the selected papers.

## Move to another device

Use **Add to GitHub** or **Update GitHub**. Select one personal repository, review visibility and filenames, then confirm. The snapshot contains the full indexed text and study material. Original files are optional. Saving again creates a Git revision when files change. There is no background sync.

See [GitHub setup and restore](GITHUB.md) for the three-file restore procedure. A restored index works without rerunning analysis. It restores text and claims only. A PDF is needed for page annotation.
