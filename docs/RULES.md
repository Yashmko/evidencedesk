# Future AGI Hacks · rules checked 29 December 2026

Read the [live event and FAQ](https://spaces.geekroom.co.in/hackathons/future-agi-hacks) and all nine numbered pages of the [participant guide](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf). The event's problem links point to the same guide. No registration or submission performed.

| Requirement | Evidence or release gate |
|---|---|
| Online, free, global, 1–4 people. Build from 15 Dec 2026. Register by 31 Dec 11:59 PM IST | Participant must confirm registration and disclose prior work |
| Choose one problem and track, also eligible overall. One prize maximum | 05 Research and knowledge work, 01 Best agent for a real job |
| Track 01 uses Omega. Judges supply unseen work and interrupt it. Finishing wins the test | Real workflow, persisted receipts, live restart drill |
| Hard-coded answers disqualify. Problem 05 asks for real sources and catching errors | Passage checks, abstentions, independent replay |
| Event FAQ requires Future AGI evaluation, guarding or observation | Local Agent Learning Kit evaluation |
| Guide pp. 6, 8 gives +10 for tracing AND evals during build and demo | Show full TraceAI run, scored test set and fix motivated by a failure. Include screenshots |
| Four equal 25% criteria | Value for report authors, live end-to-end operation, hallucination prevention, agent design including human approvals |
| Submit via Spaces by 7 Jan 2027 11:59 PM IST | Public runnable GitHub and README/setup, problem, track, stack, demo ≤3 min, anti-hallucination paragraph, bonus screenshots. Public release **blocked pending owner approval** |
| Round 1 mentoring and elimination Jan 9–10, finals Jan 16 | Prepare live unfamiliar task and worker interruption |

## Implementation references

Registry checks returned 1.17.0 for [Omega CLI](https://www.npmjs.com/package/@future-agi/omega), [core](https://www.npmjs.com/package/@future-agi/omega-core) and [SDK](https://www.npmjs.com/package/@future-agi/omega-sdk). Use the latter two directly, no global CLI. Reviewed [upstream examples](https://github.com/future-agi/omega), [threads and SQLite](https://docs.futureagi.com/docs/omega/how-to/workflows/keep-workflow-state-on-a-thread), [crash recovery](https://docs.futureagi.com/docs/omega/how-to/workflows/resume-after-a-crash), [durability](https://docs.futureagi.com/docs/omega/guides/durability-rewind-hitl), [retrieval evaluation](https://docs.futureagi.com/docs/evaluation/builtin/hit-rate) and [Agent Learning Kit](https://www.npmjs.com/package/@future-agi/agent-learning-kit) 0.4.1 offline API. No hosted account required for local checks.
