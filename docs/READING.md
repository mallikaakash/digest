# Reading with Digest

## A short reading loop

1. **Find the claim.** Open the guide and skim its extracted sentences. Jump straight to the result the authors think matters.
2. **Check the evidence.** Read the figure caption, baseline, evaluation conditions and limitations. Ask “What changed, compared with what, and where does it fail?” Use the page links to check the answer. Go deeper into the method when it changes your interpretation.
3. **Leave one useful trace.** Highlight the sentence you would want tomorrow. If needed, add one note in your own words about why the result matters.
4. **Recall before rereading.** When you return, the paper opens on the saved page. Try to reconstruct the highlighted idea before revealing the passage in Chat. Skip this any time. There is no review queue or extra model request.

For two-column PDFs, place the pointer over the column and use Ctrl or Command plus the wheel, or pinch on a supported trackpad. The percentage button restores fit width. Drag the chat divider to change the reading area.

## From a file to a grounded answer

Suppose you ask “Does the gain survive a smaller training set?” The path through Digest is as follows.

| Stage | What happens | What can go wrong |
| --- | --- | --- |
| Extract | The local reader saves the PDF. Indexing reconstructs page text and infers headings using typography and heading patterns. | Run [local vision](VISION.md) to transcribe scans and read diagrams. Figures and complex columns can lose meaning in text extraction. |
| Chunk | Each passage has an ID, paper, page and section. A heading or page break starts a new passage. Long passages split near sentence or word boundaries within 1,800 characters. | An experimental condition can fall in the adjacent chunk. |
| Embed | The offline default uses SQLite FTS5 and BM25 term ranking. Embeddings are optional. | Shared terms help. “Smaller training set” and “low-resource regime” may share no terms. |
| Index | Digest embeds batches of up to 32 passages, then replaces text and vectors in a SQLite transaction using sqlite-vec. Unchanged source revisions retain saved explanations. | Changing embedding models changes the meaning of the coordinates. Reindex affected papers before comparing distances. |
| Retrieve | Digest ranks terms, boosts exact matches and numbered figure or table references in chat, and combines optional vector results by chunk ID. | A full question rarely occurs verbatim. A short term such as “ablation” can work better. |
| Answer | The chat provider gets the question and retrieved text with IDs, pages and section labels. The model returns Markdown and cited IDs. Digest keeps only retrieved IDs and attaches excerpts from the text. | An ID establishes where to look. It cannot establish that the passage supports every claim. Check the linked page. |

### How the modes differ

- Library search considers up to 40 keyword and 30 vector hits. It can work with no chat provider.
- Single-paper chat usually retrieves six passages and supplies up to six recent messages. A clarification tied to a selection uses the page context. **Research** asks the model to plan up to three additional searches and fetches up to two passages per search within the same paper.
- A comparison retrieves up to four passages per paper and keeps ten overall in round-robin order. Digest requires valid citations from at least two papers before showing a model comparison. A three-paper answer still needs checking for coverage of all three.
- The [paper index](PAPER_INDEX.md) links verified quotations to source blocks. The opening guide also ranks extracted sentences locally. Detailed explanations use the configured model on representative passages. A short excerpt can omit important context. Chat excerpts start at a literal question match when present, otherwise at the beginning of the passage, and are limited to 200 characters.

### What leaves the laptop

Full-text indexing stays on the device. Optional model embeddings use Ollama or an OpenAI-compatible endpoint and are padded or truncated to 1,536 dimensions and normalized. A remote embedding endpoint receives passage text during indexing and queries during search. Remote chat receives the relevant prompt, passages and conversation context. GitHub receives files only on a confirmed save. Choose local providers for private material.

### Next experiment

Test whether one optional question on return improves recall of the claim, evidence and caveat a day later. Measure time to reach the supporting page and delayed recall together. [Retrieval practice research](https://pubmed.ncbi.nlm.nih.gov/16507066/) motivates this experiment. Digest's effect has not been measured.

For [OpenUI](https://www.openui.com/docs/agent/core-concepts/generative-ui), the best first experiment is a comparison table where each result opens its supporting page. Allow only predefined read-only components and validated citation IDs, keep a Markdown fallback and measure whether readers reach the right evidence faster. Keep export and other write actions outside generated content.

Implementation references include [chunking](../lib/ingest/chunk.ts), [visual ingestion](../lib/ingest/vision.ts), [retrieval](../lib/chat/retrieve-chunks.ts), [single-paper chat](../lib/chat/single-paper.ts), [comparison](../lib/chat/multi-paper.ts) and [guide generation](../lib/study/guide.ts).
