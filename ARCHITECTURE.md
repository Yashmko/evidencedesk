# Architecture

![Local data flow](docs/architecture.svg)

## Execution boundaries

A Fastify server binds to loopback. It validates requests with Zod and forks a short-lived file parser with a 20-second deadline and 240 MiB JS heap limit. The parser extracts normalized text per PDF page, Word main-body text, Markdown or UTF-8 text. CSV headers and raw logical records retain row references. The server fingerprints original bytes, stores the normalized snapshot and queues a random audit ID with a separate workflow UUID. File parsing before enqueue is synchronous from the user's perspective. A client disconnect after enqueue leaves the job running. Server-sent events announce durable state changes. React loads the corresponding audit without holding any task lease.

## One agent, specialized tools

The worker registers real `tool` definitions with `createOmega` from the SDK. `AgentWorkflowRunner` in omega-core executes a bounded extraction graph, a three-node graph per claim, and a publication graph. Session ID is the durable workflow UUID. Each slot has a deterministic graph ID. Omega orders and invokes the tools and produces checkpoints. The application owns the outer queue, cursor, SQLite storage, cancellation, event stream and human approval. There is no simulated model turn.

1. **extract_claims** segments text, records page-local UTF-16 offsets, terms, operation, years and quantities.
2. **find_evidence** scores lexical overlap and scope, restricts explicit numerical citations, and retrieves passages and CSV rows. A local model can reorder closely matched candidates. It cannot change a verdict, introduce sources or run tools.
3. **compare_values** checks dimensions, uses decimal arithmetic and tests other aligned candidates for conflict. The result records normalized operands, expression, computed result and presentation precision.
4. **check_citations** verifies literal slices, scores statement and quotation matches, grounding and correction content with local ALK, and commits the finding. Failures block publication.
5. **publish_audit** validates the completed count, saves summary totals and enables exports. Final audit data is the relational ledger and summary. PDF, HTML, CSV and drafts are rendered on demand so decisions stay current.

TraceAI's `register` uses an explicit local span processor. Tool spans link to an audit-attempt root. Only IDs, names, timing, status and slot metadata enter the span ledger. The output snapshots are viewable in exported JSON. The included [trace viewer](docs/traceai.html) and [evaluation viewer](docs/evaluation.html) render recorded SDK data locally.

## Crash boundaries and consistency

* jobs stores project, claims, cursor, last Omega checkpoint, status, owner, attempts, failure count and summary. tools has a unique (job, slot, name) receipt. findings has a unique (job, slot) plus separate mutable decision. events and spans preserve history. Cascading deletion covers all five tables.
* Each write checks current ownership inside BEGIN IMMEDIATE. The receipt and dependent write commit together. SQLite uses WAL with synchronous FULL. Large text stays outside the checkpoint. Graph tools return a reference. The application receipt ledger replaces the optional Omega tool journal.
* After a superstep, an awaited Omega event handler saves the latest nonterminal checkpoint. A new worker reclaims running jobs, restores the cursor, re-registers the tools and calls runner.resume when a snapshot exists. A committed tool with an older snapshot returns its receipt. At a completed slot boundary, cursor advancement and snapshot clearing are atomic. A crash before commit can repeat computation.
* One automatic retry is allowed. Explicit cancellation invalidates ownership and retains partial results. Resume requeues the same ID. A cancelled model call can finish locally, but the guard prevents a stale finding commit. The queue assumes one local worker, one trusted desktop user and one store.
* Human decisions never mutate normalized input. Descending offsets prevent earlier edits from shifting later coordinates. A draft contains only approved replacements.
