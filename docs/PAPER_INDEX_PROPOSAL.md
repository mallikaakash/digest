# Paper indexing proposal

Design goals and acceptance criteria. See [current behavior and boundaries](PAPER_INDEX.md) for the implemented workflow.

## Reader experience

Open a paper and get a short answer to “What changed, why does it matter, and how do we know?” Show the main contribution, three to five takeaways where supported, and the strongest caveat. Each point expands into **Claim**, **Explanation**, **Evidence** and **What to check**. Clicking a location opens the exact paragraph, equation, figure or table. Keep the full section walkthrough, methods, assumptions, and appendices one level deeper.

Example from [Attention Is All You Need, v7](https://arxiv.org/html/1706.03762v7), with [PDF page 8](https://arxiv.org/pdf/1706.03762v7#page=8) as a secondary location:

| Field | Example |
| --- | --- |
| Claim | Transformer (big) achieved 28.4 BLEU on WMT 2014 English-to-German. |
| Stated | Abstract |
| Explained | Section 6.1, Machine Translation |
| Measured | Table 2, Transformer (big), EN-DE column |
| Reviewer question | Does this comparison isolate architecture from training budget? |
| Why ask | Table 2 reports different estimated training costs across systems. The reported score alone cannot isolate the effect of each design choice. Check the controlled variations in Section 6.2. |

Keep author-stated limitations separate from reviewer hypotheses. A reviewer question needs an evidence anchor, a reason and a check that could resolve it. Absence of information means “not found in the material reviewed.” Never present that as proof an experiment was omitted.

## Capture the best available source

1. Resolve the canonical ID and pin the revision before fetching. Store requested URL, resolved URL, timestamp, MIME type, byte hash, license when known, parser version and a list of coverage gaps. Validate the body and identity independently of the response status.
2. For arXiv and Hugging Face paper links, prefer the revision's TeX source. Inspect the payload format. Bound expanded size, file count and nesting. Reject symlinks, unsafe paths and external includes. Never execute TeX, arbitrary macros or shell commands. Locate the root document, follow local includes in order and preserve labels, cross-references, math, tables, captions, bibliography and figure assets. Record unresolved commands. Use same-version arXiv HTML to recover structure or as a fallback. Retrieve the PDF on demand for the annotated reader or when the other sources are insufficient. Keep a source-only paper readable before a PDF exists.
3. For DOI and publisher links, resolve the canonical publication. Prefer permitted full-text XML or structured HTML. Check authors, title and revision before accepting a repository copy. Label a preprint separately. For general articles retain headings, lists, code, math, images and table cells before generating a reading copy. Use a rendered capture only when needed. For blocked or private material let the user supply a saved page or PDF. Never transfer browser credentials.
4. For uploaded PDFs preserve text positions, column ordering, page coordinates and captions. Crop figures and tables from the original page when embedded assets are incomplete, especially for vector diagrams. Record source coordinates and hashes. Mark scanned pages as unread until OCR or a vision provider actually reads them.
5. Use bounded retries for timeouts, throttling and temporary server errors. Respect Retry-After, limit concurrency per host, cache successes and validate redirects and public IPs on every hop. Detect error pages, abstract-only responses, mismatched versions and missing sections. Show complete, partial or blocked status with a reason. Do not send a partial document to paid analysis as though it were complete.

## Source map and tools

Keep one SQLite record per document revision. Each source block has a stable revision-scoped ID, type, order, section path, content, source locator and references. Locators can include TeX file and lines, an HTML fragment and text quote, or PDF page and normalized rectangle. Match text across representations with unique context around the span. Only expose page jumps for verified matches. Retain ambiguous matches as section links. Reindexing must leave previous annotation anchors usable.

The application owns fetching, parsing, file access, cost limits and GitHub writes. The model receives read-only tools scoped to the active revision:

- `outline()`, `read_blocks(ids)`, `search(query)` and `follow_reference(label)`
- `table_cells(table_id, rows, columns)` with headers, units and footnotes
- `figure(figure_id)` with caption and nearby references, plus a crop when supported and permitted
- `verify_span(block_id, quote)` with deterministic matching against source text

No model-selected URLs or filesystem paths. Treat documents and tool results as untrusted material. Implement the same steps in the application for providers without tool calling or strict structured outputs.

## Analysis and reuse

- **Local preparation.** Build the outline, block map, links, figure list and full-text index without a model. Make search available immediately.
- **Coverage.** Estimate input, image and output tokens before calling the configured provider. Include the complete ordered document when it fits. Otherwise use section batches with a shared outline, neighboring context and referenced blocks. Keep a coverage ledger for every section and appendix. Never truncate silently.
- **Synthesis.** Extract the question, prior approach, contribution, mechanism, experimental conditions, baselines, primary results, assumptions and limitations. Merge repeated claims while keeping separate statement, explanation and evidence anchors. Produce the short guide and detailed section explanations from the same records.
- **Verification.** Check ID membership, quote matches, numeric values, units, comparison direction and table headers in code. Reopen the relevant original blocks for a separate review of support, contradictions, alternative explanations and missing controls. Downgrade or omit unsupported assertions. A matching quote alone cannot establish entailment.
- **Chat.** Load the compact overview, then retrieve relevant claim records and original blocks. Search the entire source when a question falls outside the overview. Cite the original and say when evidence is insufficient. Never use a generated summary as sole evidence.
- **Cost and privacy.** Keep remote whole-paper analysis opt-in, separate from ordinary chat. Name the provider, text and image scope, approximate usage and spending limit before enabling automatic analysis. Use a text-only path for compatible providers. Label caption-only interpretations. Persist stage outcomes by revision, parser, schema, model and prompt version. Resume interrupted jobs and regenerate only changed or failed stages. Keep old results until replacements validate.

## GitHub archive

Extend the existing confirmed snapshot under `papers/<paper-id>/` with `revisions/<revision-hash>/` containing `manifest.json`, `blocks.jsonl`, `claims.json`, `guide.md` and `review.md`. Store evidence IDs and provider/model provenance. Keep notes, chat and annotations linked to their source revision. Include original files, images and long excerpts only when selected and permitted. Never export credentials or private prompts. Preview visibility and file list before writing one commit to the restricted repository. Support restoring a validated index from those files on a new laptop without rerunning the model.

## Acceptance checks

Use held-out examples covering multi-file TeX, source-only papers, PDF-only submissions, articles with dynamic content, scanned pages, missing figures, a wrong revision and blocked sites. Check exact evidence jumps, table values and units, distinction between cited results and the authors’ own results, appropriate abstention, restart recovery, zero model calls on unchanged reopen, and archive round-trip. Track cost and latency alongside coverage and unsupported-claim rate. Add independent agents only if they improve blinded review at an acceptable cost.
