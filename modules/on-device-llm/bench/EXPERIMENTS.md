# On-device engine experiments

Every optimization of the on-device engine is measured here before it ships, negative results included, so the
same idea is not tried twice. Host: Apple M4 Max (48 GB) running the engine's own sources (`quock-llm-bench`), unless
a row says iPhone. Quality is teacher-forced on 30 Italian/English prompts × 128 greedy tokens (3,840 positions),
compared at T = 0.7 against Ollama's full-precision build of the same model.

Acceptance bar (math council, 2026-11-23): mean KL ≤ 0.005 versus the build it replaces, top-1 agreement ≥ 98%,
p99 KL ≤ 0.1; speed is the median of repeated runs. `bench suite` re-checks shipped builds against
`baselines.json` on every run and appends to `results.jsonl`.

## Shipped

| Change | Model | tok/s | Peak MB | KL vs BF16 | Top-1 |
|---|---|---|---|---|---|
| Ollama mxfp8 build as downloaded | 0.8b | 297 | 1186 | — | — |
| + tied head → affine 8-bit g128 at install | 0.8b | 351 | 951 | 0.018 | 95.2% |
| Ollama mxfp8 build as downloaded | 2b | 157 | 2533 | — | — |
| + tied head → affine 8-bit g128 at install | 2b | 188 | 2063 | 0.011 | 96.1% |
| BF16 build → body affine 6-bit g64 + head 8-bit at install | 0.8b | 380 | 817 | 0.020 | 95.1% |
| BF16 build → body affine 6-bit g64 + head 8-bit at install | 2b | 221 | 1758 | 0.0088 | 96.6% |

The 6-bit-from-BF16 install is faster and smaller than the mxfp8 build on both sizes, and more accurate on 2b; it
costs a larger one-time download (0.8b 1.45 vs 0.98 GB, 2b 3.6 vs 2.3 GB).

## Head (tied embedding / LM head), 0.8b, vs the shipped mxfp8 build

| Head | tok/s | Peak MB | Mean KL | p99 | Top-1 | Verdict |
|---|---|---|---|---|---|---|
| affine 8-bit g128 | 351 | 951 | 0.0018 | 0.013 | 98.6% | shipped |
| affine 8-bit g64 | 348 | 959 | 0.0017 | 0.012 | 98.6% | pass |
| affine 6-bit g64 | 361 | 898 | 0.0031 | 0.024 | 97.6% | fail (top-1) |
| affine 6-bit g32 | 363 | 913 | 0.0033 | 0.018 | 97.7% | fail (top-1) |
| affine 5-bit g32 | 371 | 877 | 0.0075 | 0.051 | 96.8% | fail |
| affine 4-bit g64 | 356 | 837 | 0.032 | 0.236 | 93.0% | fail |

Head GEMV alone (248320 × 1024): BF16 1.198 ms, q8 0.718, q6 0.548, q4 0.430; it is ~36% of a 0.8b decode step.

## Body width, from the BF16 build (+ 8-bit head), vs BF16

| Body | 0.8b tok/s / KL / top-1 | 2b tok/s / KL / top-1 |
|---|---|---|
| 8-bit g64 | 330 / 0.0035 / 97.8% | 192 / 0.0019 / 98.2% |
| 6-bit g64 | 380 / 0.020 / 95.1% | 221 / 0.0088 / 96.6% |
| 5-bit g64 | 395 / 0.058 / 90.9% | 238 / 0.031 / 93.6% |
| 4-bit g64 | 414 / 0.227 / 83.7% | 269 / 0.140 / 88.0% |
| 4-bit g32 | 421 / 0.158 / 86.4% | — |

## Rejected

- **Gemma 4's speculative drafter** (`draft.*` in Ollama's gemma4 builds: a 4-layer `gemma4_assistant` that reuses
  the target's KV cache, run through mlx-swift-lm's `MTPSpeculativeTokenIterator`; `bench mtpprep` / `mtpbench`).
  Only ~25% of drafted tokens are accepted (47% for the first position). On the BF16 build it gains x1.20-1.32
  greedy and x1.17-1.21 sampled, but on the 6-bit build the app installs it loses: 149 -> 143 tok/s greedy, 140 ->
  125 sampled. Block sizes 2, 3 and 6 are no better than 4. It would also need the multimodal Gemma 4 target with
  its 321 MB vision tower, which does not fit beside the model on an 8 GB iPhone. Greedy output diverges from plain
  decoding only late and between equally likely words (batched verification is not bit-exact).

- **Ollama nvfp4 builds** (0.8b): 396 tok/s but KL 0.27, top-1 81%, factual errors in Italian.
- **6-bit from the mxfp8 build** instead of BF16 (0.8b): KL 0.030 / 93.5% vs 0.020 / 95.1% — re-quantizing a
  quantized body compounds the error.
- **4-bit with sensitive layers kept at 8-bit** (0.8b; first/last layers, attention, or down_proj): KL 0.10–0.19.
- **Signed block-Hadamard rotation before quantization** (`prism_hadamard_qwen35`, online input rotation):
  quality only 5–10% better (0.8b 4-bit 0.227 → 0.207; 2b 4-bit 0.140 → 0.125; 2b 5-bit 0.031 → 0.030) while decode
  fell 30–45% (0.8b 4-bit 414 → 226 tok/s; 2b 5-bit 238 → 162). These small models' low-bit error is not
  outlier-driven, and the per-layer float32 transform costs more than it saves.

## Prompt-prefix reuse across turns (shipped)

6-turn chat, qwen3.5:0.8b, greedy (`bench chat`): prefill at turn 6 is 124 tokens instead of 551, time to first
token 0.027 s instead of 0.150 s on the Mac. Chunked prefill is not bit-exact on the GPU, so `bench reusecheck`
compares reuse against a no-reuse control split on the same sequences: 0.8b mean KL 1.27e-3 (control 1.69e-3),
2b 7.2e-4 (control 1.24e-3) — reuse adds no error beyond the noise every chunked prefill already has.

## Production sampler (deferred)

Temperature + top-p costs 11.5% of decode on 0.8b (397 → 351 tok/s) and 7.2% on 2b (225 → 209) on the Mac,
measured ABAB. Per step (`bench samplerbench`, above a ~0.19 ms sync floor): full-vocabulary argSort ~0.15 ms,
categorical ~0.12 ms, logSoftmax ~0.05 ms. An exact sort-free sampler needs a custom Metal kernel (estimated 1–1.5
weeks) for an estimated 2–4% on the iPhone, where decode is bandwidth-bound; deferred behind larger wins.

## Gemma 4 E2B with the per-layer embedding table on flash (shipped)

gemma4:e2b-mlx (Ollama nvfp4 body) carries a 4.48 GiB BF16 `embed_tokens_per_layer` table; each token reads one
17.5 KiB row of it. `FlashEmbedding` keeps the table in its downloaded file and reads rows with `pread` (F_NOCACHE),
the ds4 "Engram" pattern. Mac M4 Max: peak memory 6117 → 1642 MB, decode 169 → 135 tok/s (the row read needs the
sampled token, which breaks GPU pipelining; expected 3–10% on the bandwidth-bound iPhone), KL 0 and top-1 100% vs
the in-RAM table, all functional checks pass. Ollama's MLX build ships no chat template (Ollama renders prompts in
Go), so the app installs a Gemma 4 template; the e2b-mlx build declares no thinking capability.

## Gemma 4 E2B body: Ollama nvfp4 vs 6-bit from BF16 (shipped: 6-bit)

Both with the per-layer table on flash and judged against gemma4:e2b-mlx-bf16 with the table in RAM:

| Build | Mean KL | p99 | Top-1 | tok/s | Peak MB |
|---|---|---|---|---|---|
| gemma4:e2b-mlx (Ollama nvfp4 body) | 0.455 | 7.40 | 88.0% | 135 | 1642 |
| gemma4:e2b-mlx-bf16 → body 6-bit g64 + head 8-bit at install | 0.025 | 0.51 | 97.2% | 122 | 1953 |

The 6-bit install is 18× closer to full precision for 10% of decode speed and 310 MB more memory, and passes every
functional check including reasoning (the BF16 build declares thinking; the nvfp4 one does not). Download is 8.9 GB
instead of 6.6 GB. The app catalog now offers gemma4:e2b-mlx-bf16, which the installer turns into this build.

## Idle-time prefill of the next turn's history (shipped)

The reply cannot be resumed from the cache that generated it: Qwen's template renders a past reply without the empty
think block the generation prompt carried, so the next prompt diverges right after the assistant marker. Instead,
once a reply completes, the engine renders the history with two different placeholder messages, keeps the tokens
both share (everything up to where the next user message starts, whatever the template), and prefills them into a
copy of the turn's cache while the reply is read. The next message takes over what was read so far; only a chat title
waits for all of it.

6-turn chat on the Mac: prefill at turn 6 is 22 tokens instead of 124 (qwen3.5:0.8b) and 18 instead of 574 cold
(gemma4:e2b). On the iPhone, qwen3.5:2b's second turn had spent 1.26 s re-reading 139 tokens before its first token.
`bench reusecheck` now replays both resume points: mean KL vs cold 0.8b 1.67e-3 (control 1.69e-3), 2b 1.14e-3
(1.24e-3), gemma4:e2b nvfp4 1.99e-3 (1.84e-3), gemma4:e2b 6-bit 1.24e-3 (2.70e-3): all within the noise of an
ordinary chunked prefill.

## Reading a chat before its first message (shipped)

After a load there is no snapshot, so the first message of a new chat with saved notes, or of a reopened one, read its
whole prompt cold. Once the field is focused, `prepare` now also reads the notes and the earlier turns, with the
idle-time prefill above, and a message sent meanwhile takes over the chunks already read. From send to first token on
the Mac, model already loaded, median of 5 (0.8b) and 7 (2b) runs (`bench readahead`):

| First message | Tokens read at send | qwen3.5:0.8b | qwen3.5:2b |
|---|---|---|---|
| new chat with notes, as before | 177 | 0.054 s | 0.094 s |
| new chat with notes, read ahead | 15 | 0.035 s | 0.040 s |
| notes and 6 turns, as before | 1194 | 0.163 s | 0.393 s |
| notes and 6 turns, read ahead | 15 | 0.043 s | 0.082 s |
| the same, sent 0.1 s into the read | 682 / 810 | 0.167 s | 0.338 s |
| another chat, as before | 1043 | 0.223 s | 0.320 s |
| another chat, sent 0.1 s into the read | 1043 | 0.230 s | 0.381 s |

A message that does not follow what is being read waits for the chunk in flight and nothing else, so idle chunks are
128 tokens instead of 512: 48 ms each on 2b instead of 159 to 175, for 10 to 18% less prefill speed (`bench chunks`:
2,653 tok/s against 2,934 to 3,211; 0.8b 5,782 against 6,540 to 7,064). 64 tokens are slower again (2,551 and 4,484).
`bench reusecheck` with these chunks: 0.8b mean KL 1.31e-3 (control 1.51e-3), 2b 1.31e-3 (control 1.08e-3), both within
its limit.

On an iPhone 16 Pro Max with qwen3.5:2b (2026-12-28), one long chat reopened after the app was closed, read off the
screen, from send to the first words, against the time from the field's focus to send:

| Focus to send | First words after send |
|---|---|
| 4 s | 12.7 s, 9.7 s |
| 10 s | 3.4 s |
| 19 s | 3.1 s, 4.1 s |
| 39 s | 2.7 s |

A second message in a new chat takes 1.7 s the same way, screen reading included. The build before was not measured in
this chat; the self-test logs the engine's own times as `reopened chat read=no|yes`.

A chat whose last reply was cut is not read ahead. The read would take the half answer as a finished turn and replace
the snapshot that ends where the reply began. Continue resumes the open turn from that snapshot, so it reads only the
half answer. The cost: with no snapshot left (after a relaunch, an unload or a reply in another chat), the next
message or Continue in such a chat still reads all of it at send.

## iPhone 16 Pro Max (A18 Pro, 8 GB), 2026-11-24

Release build, self-test (`-QuockLLMSelfTest`), models downloaded and optimized on the phone.

| Model | Before today | Now | Peak memory |
|---|---|---|---|
| qwen3.5:0.8b | 40-44 tok/s (mxfp8 build) | 63 tok/s | 1.12 -> 0.77 GB |
| qwen3.5:2b | 13.5 tok/s, killed by jetsam on long replies | 27-28 tok/s, 1,216-token story fine | 2.54 -> 1.75 GB |
| gemma4:e2b | did not fit (6.4 GB) | 19 tok/s, reasoning answers 391 | 1.98 GB |

Chat on 2b: turn 2 prefills 14 tokens instead of 139 (time to first token 0.21 s instead of 1.26 s), turn 3 17
instead of 143 (0.40 s instead of 0.93 s). Gemma's flash table costs relatively less on the phone than on the Mac:
Mac/iPhone decode ratio 6.4 for Gemma against 7.9 for qwen 2b. Background downloads survived two app kills
mid-transfer: each relaunch adopted the running 4.5 GB transfer and staged files instead of starting over.

## qwen3.5:4b on the same iPhone, 2026-12-26: not offered

With the increased-memory-limit entitlement (iOS 27.2) the app may use 6.4 GB, about twice what it had, and 4b loads in
3 to 6 s and writes at 9 to 11 tok/s with 2.2 GB of that limit still free. The phone itself does not have that memory:

- Loading it sets off iOS's memory warning every time.
- Opening and closing Control Center during a reply left it at 0.3 to 0.5 tok/s in 3 tries of 5, once for over three
  minutes. The phone was neither hot nor in the background; memory compression is the likely cause.
- With the weights wired for the reply (`WiredMemoryTicket`) the speed came back within 3 s each time, then iOS killed
  Quock in front (`vm-pageshortage`: 6 GB wired, hundreds of other processes ended).

Tried again on 2026-12-28 in 4 bits (nvfp4, 2.56 GB): it answers, but iOS purged memory 68 times in 40 s (2b: 6 in 25 s)
and its own services restarted. On the Mac it gets 46 of 50 easy and 38 of 40 harder questions right, 2b 45 and 33.

So an 8 GB iPhone keeps offering what 35% of its RAM can hold. One that reports 10 GB or more offers what 40% can, not yet
measured on such a phone.

## LFM3 1.7b and Nemotron 3.5 Bolt e2b, 2026-12-28: offered

Both from Ollama's bf16 builds, body in 6 bits and head in 8 at install, judged against the bf16 build. LFM3 over 16
prompts of 96 tokens, Bolt over 12 of 64: fewer positions than the tables above, so neither is in `baselines.json` yet.

| Model | KL | Top-1 | tok/s | Peak MB | Checkable instructions followed |
|---|---|---|---|---|---|
| lfm3:1.7b | 0.019 | 96.4% | 234 | 1593 | 56 of 80 |
| qwen3.5:2b, for comparison | 0.0088 | 96.6% | 221 | 1758 | 54 of 80 |
| nemotron-3.5-bolt:e2b | 0.019 | 97.5% | 111 | 1953 | 77 of 80 |
| gemma4:e2b, for comparison | 0.025 | 97.2% | 122 | 1953 | 76 of 80 |

The last column is 20 prompts, 15 of them Italian, asked 4 times each and marked by a script ("answer with one word",
"only a JSON with these keys"). Read by hand, LFM3's Italian is cleaner than Qwen 2b's, though it gets authors and rivers
wrong; Bolt and Gemma write almost the same replies.

On the iPhone 16 Pro Max, read off the screen: LFM3 writes about 24 words a second (qwen3.5:2b 19) and keeps 18 to 24
after Control Center is opened during the reply; Bolt writes 12 to 19. Its first load took 13 s, the next one 2.4 s.

- With reasoning off, LFM3 closed a block it had never opened in 2 replies of 18, right after its answer, and answered
  again. Keeping the mark out of its choices is not the cure: of 72 short replies 2 then ran to the 2048-token cap,
  the model arguing with itself. Now the mark ends the reply: none of those 72 did either, nor 56 longer ones.
- With the user's notes in the request, LFM3 named them in 11 plain answers of 40 (Qwen 2b in 2), and answered an
  Italian request for an e-mail in English 4 times of 4, so it gets none.
- Prefix reuse, read-ahead, Continue and the 768-token thinking limit work with both.

## nemotron-3-nano:4b, 2026-12-28: not offered

It runs (KL 0.0026, 132 tok/s, 75 of 80 instructions, prefix reuse sound), but it peaks at 3.4 GB, more than the 35% of
its RAM Quock offers on an 8 GB iPhone, and its Italian is broken: it names "Città del Sole" as Australia's capital. NVIDIA lists English
alone. Its family, `nemotron_h`, stays refused. To allow it, check first that `hybrid_override_pattern` holds only
`M`, `-` and `*`, one a layer: the library ends the process on an unknown letter and on an empty
`time_step_limit_min`, and `E` builds a mixture-of-experts layer nobody has read.

## nemotron-3.5-bolt:e4b, 2026-12-28: held until a 12 GB iPhone has run it

Mac only, no 12 GB iPhone was at hand: KL 0.017 and top-1 97.0% over 640 positions against full precision, 69 tok/s,
peak 3.9 GB, 80 of 80 instructions, prefix reuse sound. Reasoning stopped at the limit in both hard prompts. In
20 questions its Italian was clean and its one wrong fact was the year of "I promessi sposi". Gemma e4b was not run
on the same questions.

## Bonsai 2 4b, 2026-12-29: offered

Three-valued weights of a 4B Qwen 3.5, which Ollama has as GGUF only. The install repacks them as MLX 2-bit weights in
8 s and 140 MB of memory. A script of its own compared the result with the GGUF: all 4,205,751,296 weights are equal
(the 24 `A_log` tensors, a logarithm of the source, to 1e-6).

Measured on an M4 Max that other work was using too, so the speeds are a floor:

| Model | tok/s | Prompt tok/s | Peak MB | Peak MB, 1,343-token prompt |
|---|---|---|---|---|
| bonsai-2:4b | 142 (best 155) | 1,087 to 1,294 | 1367 | 2744 |
| qwen3.5:2b, same hour | 144 (best 222) | 2,955 to 3,217 | 1740 | 2663 |

Right answers, all with the app's own sampling and marked by a script: 20 instructions asked 3 times (Gemma 4), 52
questions asked 3 times, and the 57 questions both Qwen-based models were asked once with thinking on:

| Model | Instructions | Facts | Sums | Logic | Italian grammar | Thinking on |
|---|---|---|---|---|---|---|
| bonsai-2:4b | 55 of 60 | 31 of 48 | 34 of 36 | 28 of 39 | 13 of 33 | 44 of 57 |
| qwen3.5:2b | 40 of 60 | 29 of 48 | 27 of 36 | 19 of 39 | 13 of 33 | 40 of 57 |
| gemma4:e2b | 76 of 80 | 42 of 48 | 36 of 36 | 35 of 39 | 20 of 33 | not run |

- Better than qwen3.5:2b at instructions, sums and logic, in less memory. Worse than gemma4:e2b in every column.
- Its Italian is as broken as qwen3.5:2b's: "Mi verrebbe meglio rimanere a casa tonight", "romputo", "oameni". It gives
  *I promessi sposi* to Piranesi, and to Boccaccio with sampling off, so the sampling is not the cause.
- With thinking on it was asked 80 questions: sums 20 of 20, logic 18 of 19, Italian grammar 4 of 15.
- The 768-token thinking limit does not hold well. In 19 of those 80 replies the model went on reasoning in the answer
  after its block was closed: 11 show a stray `</think>`, 8 ran to the 2048-token cap. qwen3.5:2b, already offered, did
  it in 13 of 57. The 8 worst questions asked twice more: 9 of 16 replies; with Qwen 3's closing sentence, 4 of 16.
  Later the same day, with the limit held better, it was 2 of 72 replies.
- Prefix reuse (`reusecheck`: mean KL 1.4e-5, limit 1e-3), Continue and unload work.

## Bonsai 2 9b, 2026-12-30: runs, not offered yet

On an iPhone 16 Pro Max it wrote 20 long replies with thinking on, in 1.5 to 6 minutes each, and the system never closed
the app. One reply went on reasoning in the answer and one repeated itself up to the length limit. The limit set before
the run was none, so it is off the list; one line in `src/lib/onDevice/catalog.ts` brings it back.

Installed the same way (154 MB of memory). Its head is a matrix of its own, so the input table (286 MB) is only looked
up and stays on flash. `FlashEmbedding` cannot read it: this model looks tokens up inside a compiled step, where they
have no value yet. `FlashPackedEmbedding` maps the file and lets the CPU pick the rows; the logits are the same, bit
for bit. MLX counts the mapped file as memory in use, so the peaks below have 286 MB taken off where it is mapped.

| 1,343-token prompt, M4 Max | Prompt tok/s | Peak MB |
|---|---|---|
| table in memory, steps of 512 | 547 to 610 | 4051 |
| table on flash, steps of 256 | 599 | 3361 |
| table on flash, steps of 128 | 582 | 2895 |
| table on flash, steps of 64 | 579 | 2682 |

A step's intermediate results stay until the GPU is done with it, 3.3 MB a token. The speeds are one noisy round: with
MLX's buffer settings for a phone, steps of 512 read 495 tok/s and peak at 3255 MB, steps of 64 read 340 and peak at
2504. Loaded it takes 2.30 GB, and it answers at 49 tok/s. The whole bench process peaked at 2.99 GB of footprint,
against 4.02 GB before.

On an iPhone 16 Pro Max (8 GB) it writes 8 to 9 words a second and takes 6.1 s to the first word with the load.

Right answers with thinking off, 80 questions and 20 instructions, each asked 3 times (Gemma's 80: twice):

| Model | Instructions | Facts | Sums | Logic | Italian grammar |
|---|---|---|---|---|---|
| bonsai-2:9b | 57 of 60 | 62 of 78 | 60 of 60 | 46 of 57 | 17 of 45 |
| bonsai-2:4b | 55 of 60 | 55 of 78 | 57 of 60 | 40 of 57 | 14 of 45 |
| qwen3.5:2b | 40 of 60 | 47 of 78 | 51 of 60 | 30 of 57 | 14 of 45 |
| gemma4:e2b | 76 of 80 | 46 of 52 | 40 of 40 | 35 of 38 | 17 of 30 |

- Better than the 4b at facts, sums and logic. gemma4:e2b, a smaller model, still has the larger share of right answers.
- Its Italian reads more smoothly than the 4b's, but it writes "i diti" and "ciliegi", calls 1827 the 20th century and
  gives *I promessi sposi* to "Giuseppe Tomasi di Gemito". 4 of 240 replies ran to the token cap.
- The install takes 8 s. The script used for the 4b, reading the flash table too, found all 8,953,803,264 weights equal
  to the GGUF (the 24 `A_log` tensors to 1e-6).
- Prefix reuse (`reusecheck`: mean KL 1.1e-5, limit 1e-3), Continue and unload work.
- A limit on MLX's memory (`Memory.memoryLimit`) while a prompt is read was tried here with steps of 512: a peak of 2,970
  MB with the mapped table counted, no lower than steps of 64, and no faster.
