# Live presentation

## 90-second script

**0–20 seconds**  
Would you sign off on this sentence? “Response latency decreased by 25%.” The source is right here. The measurements are real numbers in our sample CSV, but the author used the wrong baseline. I’ll upload both files and verify the report.

**20–40 seconds**  
Select the highlighted claim. Here are the original row and the calculation. The drop is 50 milliseconds. Divide by the original 250 and you get 20%. EvidenceDesk proposes an edit. I can approve it, reject it or keep investigating. Only approved edits enter the draft.

**40–65 seconds**  
A correct number can also be an incorrect citation. This source is the 2020 Census. The sentence refers to 2021, so the claim stays unresolved. Now I’ll start a 50-state audit, stop the Omega worker and refresh the browser. Those findings are still here. A fresh worker resumes the investigation from SQLite.

**65–90 seconds**  
We used Future AGI’s Agent Learning Kit and TraceAI to inspect actual runs. An early test mistook parcel counts for years. We corrected the parser and retained the failure as a regression test. On 162 synthetic held-out claims the verifier got 153 right. It missed nine paraphrases. The author can inspect every retrieved passage, check the arithmetic and decide what to publish.

## Difficult questions

**Is this just a calculator?**  
The user supplies documents, not a formula. The workflow determines what can be checked, selects candidate passages, reconciles scope and units, chooses an operation, considers conflicting sources and prepares an audit. Its policy is deliberately bounded. Free-form reasoning is outside the default workflow.

**Where does Omega execute?**  
See src/worker.ts. The SDK registers the tools. The core runner runs the graphs, emits awaited checkpoints and resumes the next scheduled node. The app owns a SQLite cursor across graphs. A receipt prevents duplicate committed effects when the process dies between a tool write and a checkpoint.

**What exactly did Future AGI score?**  
Local Agent Learning Kit checks compare statements, verdicts, relevant quotation sets, numerical outputs and edits against references. Production checks also verify exact source slices. TraceAI spans record each tool locally. We do not claim an external judge certified factual truth.

**Why trust the improvement?**  
V1 and V2 see identical held-out inputs. We preserve both predictions and the labels. V1 accepts 36 unsupported claims. Scope checks and abstentions reduce that count to zero on this corpus. The template families repeat. The result calls for a human-labeled field study.

**What happens when the model or network fails?**  
The default is local. The optional ranker times out and falls back to lexical order. A requested public file that fails to download blocks that upload with an error. Already queued local work persists. No credentials are required.

**Can a PDF defeat the audit?**  
Yes. Scans need OCR and tables can separate a row from its header. The PDF fetch smoke test retrieved a Census number but did not resolve its year from the row. We supply the public-domain table as a documented CSV transcription for the live sample.

**Can you claim exactly-once execution?**  
We guarantee unique committed rows with transactional receipts. Computation interrupted before commit can repeat. Recovery tests compare the committed prefix and every final semantic field against a control.

**What did this cost?**  
No API credits, paid hosting or hosted CI were used. The app uses local compute and disk. A real 2 GB device remains untested.
