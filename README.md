# Noisy Parity

**LPN · HB / HB+ tag authentication · man-in-the-middle**

An interactive, browser-only lab for the HB and HB+ lightweight authentication protocols over **Learning Parity with Noise (LPN)**. Run honest rounds, break HB as a malicious reader, watch HB+ shrug that attack off, and then watch the man-in-the-middle recover the HB+ key one accept-or-reject at a time — with the exact false-reject and false-accept rates printed beside every session.

> **Not production cryptography — a teaching demo of two broken research protocols.** Both HB and HB+ on this page are broken on purpose; neither is fit to authenticate anything. Everything runs in the browser, in memory, with no backend. There is no RFC, no FIPS, and no published test-vector file for these protocols; what stands in for vectors is described under **Build & Verify**.

## What It Is

HB (Hopper–Blum, ASIACRYPT 2001) and HB+ (Juels–Weis, CRYPTO 2005) are symmetric authentication protocols designed to be cheap enough for an RFID tag. Both rest on **LPN**: recovering a secret `x` from many noisy parity equations `z = a·x ⊕ ν`, where `ν` is 1 with probability `η < 1/2`, is believed hard.

- **HB, one round.** The reader sends a random challenge `a`; the tag replies `z = a·x ⊕ ν`; the reader checks `a·x = z`. Repeat `r` times, accept if at most `t` checks fail.
- **HB+, one round.** The tag first sends a blinding vector `b`; the reader sends `a`; the tag replies `z = a·x ⊕ b·y ⊕ ν`; the reader checks `a·x ⊕ b·y = z`. Two secrets, `x` and `y`.

The **security model** is tag authentication against an eavesdropper (HB) or an active attacker who talks to the tag and the reader **separately** (HB+). The headline lesson of this lab is what that model leaves out: HB+ came with a **security proof**, and an attacker who sits *between* reader and tag — altering challenges in flight and watching whether the reader accepts — recovers the whole key anyway. A proof covers only the attacker it models.

Every protocol operation, every attack, the exact binomial error rates, and the Gaussian elimination are **hand-rolled** and inspectable in `src/lpn/` and `src/attack/`; there is no cryptographic dependency, because every part is the teaching subject. The one source of randomness is `crypto.getRandomValues`; `Math.random` appears nowhere.

In the **Challenge**, students write both attacks themselves in Python, run them in the page, and measure how often they recover the key. Every game makes a new simulated tag with new random secrets.

## Exhibits

1. **One round, by hand** — `k = 8`, hand-checkable secrets. See `a`, `x`, the bitwise AND, the parity, the noise coin, the reply, and the reader's check for HB and then HB+, bit by bit.
2. **A whole authentication** — Choose `k, r, η, t`; run a session and see the per-round checks, the error count against `t`, and the verdict. Beside it the **exact** false-reject and false-accept probabilities from the binomial formulas, and an **observed** frequency over N sessions actually run in the page. Defaults to the published `k = 224, η = 0.25, r = 80, t = 20`, where an honest tag is rejected about 44% of the time.
3. **Break HB as a malicious reader** — Repeat each of `k` independent challenges, take majorities, run Gaussian elimination over GF(2) on screen, then **verify** the recovered `x` by an independent authentication run. A wrong recovery is reported as wrong.
4. **Why HB+ stops that attack** — Run exhibit 3's attack unchanged against HB+ and watch it fail: the recovered vector does not authenticate, because the `b·y` term changes every round.
5. **Break HB+ in the middle** — The centerpiece. Tamper with one bit of every challenge, watch an ordinary-looking session end ACCEPT or REJECT, and see one more bit of `x` fill in while the reader sees nothing unusual. Single-bit δ's recover `x`; then a false tag reads off `y`; then `b = 0` impersonates.
6. **What the proof covered** — The negative-claim exhibit: a single tampered session that every check calls a success, and that still leaked a key bit.
7. **Why not just listen?** — A passive eavesdropper at toy size only: exhaustive search over all `2^k` candidates for `k ≤ 16`, the work doubling with each added bit, with a plain statement that this is hopeless at `k = 224` and that the better published algorithms (BKW and successors) are named, not built.
8. **Challenge** — Write the key recovery for HB, and then the one for HB+, in Python. Predict how often your program wins, then measure it.

## Challenge: Recover the Tag's Key in Python

The [Challenge tab](https://systemslibrarian.github.io/crypto-lab-noisy-parity/#challenge) lets students write and run Python in the page. It has two exercises, at advanced level. Every game makes a new tag with new random secrets of 64 bits. The noise is 1 with probability 1/4. An HB+ session has 80 rounds, and the reader accepts when at most 20 checks fail, as in the exhibits.

| | 1. Malicious reader (HB) | 2. Man in the middle (HB+) |
| --- | --- | --- |
| **The program may call** | `ask_tag(challenge, times)`: send one challenge several times and get the list of replies | `tamper(delta, times)`: change every challenge by delta in several sessions, and see which ones the reader accepted. `false_tag(b, x)`: play the tag in one session with the reply `a·x`. `ask_tag(challenge, times)`: as in exercise 1, but this tag also uses a new `b` for each reply |
| **It must return** | x, 8 bytes | x and then y, 16 bytes |
| **It wins when** | all 64 bits of x are right | all 64 bits of x and all 64 bits of y are right |
| **Limits in one game** | 6,500 replies, 1,000 calls | 1,400 sessions, 6,500 replies, 1,000 calls |

The error of each attack follows from the binomial distribution, so students can calculate the success rate first and then measure it. The page counts wins over 10 to 20 fresh games and shows the success rate with a 95% interval.

**Exercise 1.** The program asks for each bit of x with a challenge that has a single 1, and takes a majority vote over n replies. One vote is wrong with probability `e(n) = P[more than n/2 of n replies are changed]`, and the key is right with probability `(1 − e(n))^64`.

| Replies for each bit | One vote is wrong | The whole key is right |
| --- | --- | --- |
| 1 (the control) | 0.25 | 1.0 × 10^-8 |
| 15 | 0.0173 | 32.7% |
| 101 (the worked solution) | 3.3 × 10^-8 | 99.9998% |

**Exercise 2.** A majority vote is a bad rule here, because the reader also rejects 44% of the honest sessions. If the tested bit of x is 1, the reader accepts only about 1 session in 10^20. So one accepted session is enough to know that the bit is 0. Only m rejected sessions in a row are read as a 1, and for a bit that is 0 this happens with probability `0.4403^m`. When x is known, a false tag reads y with one session for each bit and makes no error.

| Sessions for each bit of x | A 0 is read as a 1 | The whole key is right |
| --- | --- | --- |
| 1 (the control) | 0.44 | 1.2 × 10^-7 |
| 4 | 0.0376 | 29.7% |
| 20 (the worked solution) | 7.5 × 10^-8 | 99.9998% |

The program from exercise 1 can also run against the HB+ tag, with eight zero bytes in place of y. It wins no game, because the new `b` makes every reply a fair coin.

The browser tests run the starters, the worked solutions, the two controls, and the first attack against HB+. They require 10 of 10 wins for the solutions and no win for the others. An exception, a wrong return type or a timeout stops the run as an error and is never counted as a win.

The tags, the reader, the noise and the false tag are the same code that the exhibits use, in `src/lpn/` and `src/attack/`. The rules of the game are in [`src/challenge/hb-key-recovery.ts`](src/challenge/hb-key-recovery.ts). Python runs in the browser with Pyodide, which is served from this site and is loaded only when you first run a program.

**Python kit.** The panel links to `noisy-parity-python-kit.zip`, which plays the same games on your own computer. It needs Python 3.10 or newer and nothing else. Its source is in [`python/`](python/), with its own [README](python/README.md).

## When to Use It

- **Use** this lab to understand LPN, the HB family, and — above all — why a security proof is only as good as the adversary model it assumes.
- **Do NOT** use HB or HB+ to authenticate anything. Both are broken here on purpose; HB falls to a malicious reader and HB+ falls to a man-in-the-middle, live on this page.
- **Do NOT** read any performance number here as a benchmark. The attack costs are reproductions of published analysis, run at teaching sizes.

## Live Demo

**https://systemslibrarian.github.io/crypto-lab-noisy-parity/**

Run an authentication and watch an honest tag get rejected by noise; break HB with repeated challenges; then tamper your way through the HB+ key one accept-or-reject at a time — all in the browser, no install.

## What Can Go Wrong

- **The threshold trade-off.** At the originally proposed threshold `t = ⌈r·η⌉`, an honest tag is falsely rejected about 44% of the time (`r = 80, η = 0.25`). Raising `t` cuts false rejects but raises false accepts; the HB# paper notes the proposed threshold is unusably high. Exhibit 2 lets you move `t` and watch both rates.
- **The proof-model lesson.** HB+ was *proved* secure — against an adversary that attacks the tag, then the reader. The man-in-the-middle attacks both at once, and each accept-or-reject the honest reader emits leaks one bit of `x`. The proof is not wrong; its model is too narrow. This is the whole point of the lab, isolated in exhibit 6.
- **Ambiguous rejections.** A single rejection does not prove a tampered bit is 1, because an honest session already fails ~44% of the time. The attack repeats until the first acceptance (bit 0) or `m` rejections in a row (bit 1). At `m = 1` the recovered key is wrong; exhibit 5 shows this rather than hiding it.

## Real-World Usage

HB and HB+ are **research protocols** proposed for low-cost devices such as RFID tags; this lab makes **no claim that either was deployed in any product**. What endures is the **LPN assumption** itself: the hardness of learning a secret from noisy parities is one of the assumptions code-based cryptography rests on, and it reappears in lattice- and code-based constructions studied for post-quantum security. The HB family is where that assumption was first turned into an authentication protocol.

Quantum computers already exist. Even a fault-tolerant machine can be too small or slow for Q-Day, when a quantum computer could break a system like RSA at real key sizes. Post-quantum schemes run on ordinary hardware and aim to stay secure even at that point.

## How to Run Locally

```bash
npm install
npm run dev          # http://localhost:5173/crypto-lab-noisy-parity/
npm run build        # typecheck + production build to dist/
npm test             # tests of the Python kit, then the unit tests incl. the acceptance-check KAT stand-ins
npm run test:a11y    # every browser test: the WCAG 2.1 AA axe gate, the claims and the Challenge (builds first)
npm run test:claims  # the §4.1b claims suite and §4.1c verdict suite
npm run test:mutations # the §4.1c mutation ledger (applies 8 patches, confirms each kill)
npm run test:challenge-mutations # proves that the Challenge tests notice a broken rule
```

## Build & Verify

There are **no published test vectors** for HB or HB+ — no RFC, no FIPS, no CSV. What stands in for them are the acceptance values the brief derived independently of any code, and the tests assert the implementation against those:

- **A — the by-hand round table** (`k = 8`): `a·x`, `b·y`, and the HB and HB+ replies for six challenges, checked against a second, independent dot-product written inside the test ([`src/lpn/hb.test.ts`](src/lpn/hb.test.ts)).
- **B — exact error rates**: `P_FR` and `P_FA` for six `(r, t)` pairs at `η = 1/4`, cross-checked against Table 1 of the HB# paper (IACR ePrint 2008/028): `0.4403` / `4.290e-6` at `r=80, t=20`, down to `1.043e-3` / `4.646e-2` at `r=80, t=32` ([`src/lpn/rates.test.ts`](src/lpn/rates.test.ts)).
- **C — tampered-session probabilities**: `P[accept | δ·x = 1] = 9.46e-21` and `P[accept | δ·x = 0] = 0.5597` at the published size.
- **D — attack outcomes** at `k = 224, r = 80, η = 1/4, t = 20`, over seeded runs: `m = 1` recovers a **wrong** `x` (and the page reports it wrong); `m = 16` recovers `x` **exactly** in 1,600–2,500 sessions; the false tag recovers `y` in exactly 224 noiseless sessions and **fails** given a wrong `x`; impersonation with `b = 0` is accepted in 50 of 50 runs ([`src/attack/mitm.test.ts`](src/attack/mitm.test.ts), [`src/attack/false-tag.test.ts`](src/attack/false-tag.test.ts)).
- **E — chosen-challenge break of HB**: majority-vote error per equation (`1.730e-2` / `3.370e-3` / `2.742e-4` at `n = 15 / 25 / 41`); recovery is exact at `η = 0, n = 1`, and a corrupted equation is reported wrong by the verification run ([`src/attack/chosen-challenge.test.ts`](src/attack/chosen-challenge.test.ts)).
- **Fail-closed paths** (G): every parameter refusal in the invariants and every edge case is a named test, and the attacker modules are constructed with no reference to the secrets ([`src/lpn/params.test.ts`](src/lpn/params.test.ts)).

The sources read for these values are Gilbert–Robshaw–Sibert, *An Active Attack Against HB+* (IACR ePrint [2005/237](https://eprint.iacr.org/2005/237), also Electronics Letters 41(21):1169–1170, 2005) and Gilbert–Robshaw–Seurin, *HB#* (IACR ePrint [2008/028](https://eprint.iacr.org/2008/028), EUROCRYPT 2008, LNCS 4965:361–378), with HB from Hopper–Blum (ASIACRYPT 2001, LNCS 2248:52–66) and HB+ from Juels–Weis (CRYPTO 2005, LNCS 3621:293–308).

- **The Challenge** — 16 unit tests ([`src/challenge/hb-key-recovery.test.ts`](src/challenge/hb-key-recovery.test.ts)) and 16 tests of the Python kit ([`python/tests/test_kit.py`](python/tests/test_kit.py)) check the page and the kit against the same two files. [`python/fixtures/hb-key-recovery.json`](python/fixtures/hb-key-recovery.json) holds replies, reader decisions and exact error rates from a separate script that shares no code with either of them. [`python/fixtures/calls-and-answers.json`](python/fixtures/calls-and-answers.json) lists unusual calls and answers that both must decide alike. 19 browser tests run real Python in the page ([`e2e/challenge.spec.ts`](e2e/challenge.spec.ts), [`e2e/challenge-tab.spec.ts`](e2e/challenge-tab.spec.ts)). `npm run test:challenge-mutations` puts 74 deliberate mistakes into the rules, one at a time, and each one makes a named test fail. The measured hashes are in `mutation-evidence-challenge.json`.

- **Accessibility gate** — `@axe-core/playwright` scans the production build for **zero** WCAG 2.1 A/AA violations, driving every exhibit through its verdict, refusal and retirement states, and the Challenge through a finished and a stopped run, at desktop and phone width ([`e2e/a11y.spec.ts`](e2e/a11y.spec.ts)). Non-text contrast (1.4.11) and reflow (1.4.10) are measured by dedicated oracles axe has no rule for.
- **Claims and verdicts** — [`e2e/claims.spec.ts`](e2e/claims.spec.ts) re-derives each displayed probability from the values on screen and checks every count against the rows it summarizes; [`e2e/verdicts.spec.ts`](e2e/verdicts.spec.ts) pins each rendered verdict. Eight recorded source mutations ([`mutations/registry.json`](mutations/registry.json)) each break the mechanism behind a verdict, and `npm run test:mutations` confirms every one is killed by its owning test.
- **Gated CI and deployment** — [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs the unit tests, the build, and the a11y gate before any deploy; pull requests are tested but never published; Dependabot bumps auto-merge only after that same gate goes green.

## Performance

All arithmetic runs in the browser. The full man-in-the-middle recovery of a 224-bit `x` at `m = 16` runs about 2,000 tampered sessions of 80 rounds each in well under a second; the toy exhaustive search is capped at `k = 16` (65,536 candidates) so it stays instant. There is no backend and no network I/O after the static load, except that the Challenge loads Python from this site when you first run a program.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **HB authentication construction.** Nicholas J. Hopper, Manuel Blum. Secure Human Identification Protocols. ASIACRYPT 2001, pp. 52–66, 2001. [doi:10.1007/3-540-45682-1_4](https://doi.org/10.1007/3-540-45682-1_4). The original 2001 human-identification protocol construction.
- **HB+ authentication construction.** Ari Juels, Stephen A. Weis. Authenticating Pervasive Devices with Human Protocols. CRYPTO 2005, pp. 293–308, 2005. [doi:10.1007/11535218_18](https://doi.org/10.1007/11535218_18). The 2005 HB+ protocol construction for resource-constrained authentication.
- **Security proofs for HB and HB+.** Jonathan Katz, Ji Sun Shin. Parallel and Concurrent Security of the HB and HB+ Protocols. EUROCRYPT 2006, pp. 73–87, 2006. [doi:10.1007/11761679_6](https://doi.org/10.1007/11761679_6). Revisits the security proofs of HB, against eavesdroppers, and of HB+, against active attacks, for sessions run in parallel or concurrently; read it for exactly which active attacker the HB+ proof covers, the model that exhibit 6 shows a man in the middle stepping outside.
- **Man-in-the-middle attack on HB+.** Henri Gilbert, Matthew J. B. Robshaw, Hervé Sibert. Active Attack Against HB+: A Provably Secure Lightweight Authentication Protocol. Electronics Letters 41(21), pp. 1169–1170, 2005. [doi:10.1049/el:20052622](https://doi.org/10.1049/el:20052622). HB+ had been claimed secure against both passive and active attacks; this letter gives a linear-time active attack against it. Exhibits 5 and 6 and Challenge exercise 2 run that attack, and the lab follows the paper's ePrint version (2005/237) for the malicious-reader break of HB in exhibit 3 as well.
- **HB#, the repair of HB+.** Henri Gilbert, Matthew J. B. Robshaw, Yannick Seurin. HB#: Increasing the Security and Efficiency of HB+. EUROCRYPT 2008, pp. 361–378, 2008. [doi:10.1007/978-3-540-78967-3_21](https://doi.org/10.1007/978-3-540-78967-3_21). The successor its authors designed to be more efficient than HB+ and to resist man-in-the-middle attacks such as the one in exhibit 5; the lab's false-reject and false-accept rates, shown in exhibit 2, are checked against this paper's Table 1.
- **Man-in-the-middle attack on HB#.** Khaled Ouafi, Raphael Overbeck, Serge Vaudenay. On the Security of HB# against a Man-in-the-Middle Attack. ASIACRYPT 2008, pp. 108–124, 2008. [doi:10.1007/978-3-540-89255-7_8](https://doi.org/10.1007/978-3-540-89255-7_8). A man-in-the-middle attack on HB#, the repair meant to stop the attack of exhibit 5, with its cost worked out; the lesson of exhibit 6, that a proof covers only the attacker it models, repeats one protocol later.
- **Passive attacks on LPN: BKW and its variants.** Sonia Bogos, Florian Tramèr, Serge Vaudenay. On Solving LPN Using BKW and Variants: Implementation and Analysis. Cryptography and Communications 8(3), pp. 331–369; published online 2015. [doi:10.1007/s12095-015-0149-2](https://doi.org/10.1007/s12095-015-0149-2). Implements and compares BKW and its variants for solving LPN, the algorithms that exhibit 7 names, but does not build, in place of its exhaustive search.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Protocol Checker](https://systemslibrarian.github.io/crypto-lab-protocol-checker/)
- [BIKE Vault](https://systemslibrarian.github.io/crypto-lab-bike-vault/)
- [DH MITM](https://systemslibrarian.github.io/crypto-lab-diffie-hellman-mitm/)

<!-- END GENERATED RELATED DEMOS -->

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
