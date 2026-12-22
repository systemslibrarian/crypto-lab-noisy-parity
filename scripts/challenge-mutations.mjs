/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/hb-key-recovery.ts';
export const testFile = 'src/challenge/hb-key-recovery.test.ts';

const sizes = 'pins the sizes, the limits and the methods of both games';
const replies = 'sends the tag replies that the fixture gives';
const tampered = 'accepts and rejects the tampered sessions of the fixture';
const falseTag = 'accepts and rejects the false tag of the fixture';
const fresh = 'makes new keys and new noise for every game';
const honest = 'rejects an honest HB+ session as often as the exhibits do';
const wins = 'needs all bits of x, and in HB+ all bits of y too, each on its own';
const words = 'names the first part of the key that is not right, in plain words';
const table = 'decides the unusual calls and answers in the shared table as the kit does';
const limits = 'ends a game above the limits for replies, sessions and calls, and not one step earlier';
const record = 'records the returned key, the real key and what the program used';

const readerKey = `export function createMaliciousReaderChallenge(options: HBGameOptions = {}): StudentGame<Uint8Array> {
  const pool = new RandomPool(options.random ?? webCryptoSource);
  const x = options.x ?? `;
const middleKey = `export function createManInTheMiddleChallenge(options: HBGameOptions = {}): StudentGame<Uint8Array> {
  const pool = new RandomPool(options.random ?? webCryptoSource);
  const x = options.x ?? `;
const FIXED = 'fromBytes(KEY_BITS, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))';
/** Bytes that look random but are the same in every game. */
const REPEATED = 'new RandomPool({ fill: (out) => { let s = 1; for (let i = 0; i < out.length; i += 1) { s = (s * 48271) % 2147483647; out[i] = s >> 8; } } })';

export const mutations = [
  // The win condition, one part at a time.
  { name: 'an HB key with one wrong bit wins', owner: wins,
    before: 'return { wrongX, wrongY: null, won: wrongX === 0 };', after: 'return { wrongX, wrongY: null, won: wrongX <= 1 };' },
  { name: 'every HB key wins', owner: wins,
    before: 'return { wrongX, wrongY: null, won: wrongX === 0 };', after: 'return { wrongX, wrongY: null, won: true };' },
  { name: 'x is not needed against HB+', owner: wins,
    before: 'won: wrongX === 0 && wrongY === 0 };', after: 'won: wrongY === 0 };' },
  { name: 'y is not needed against HB+', owner: wins,
    before: 'won: wrongX === 0 && wrongY === 0 };', after: 'won: wrongX === 0 };' },
  { name: 'one right secret is enough against HB+', owner: wins,
    before: 'won: wrongX === 0 && wrongY === 0 };', after: 'won: wrongX === 0 || wrongY === 0 };' },
  { name: 'x and y are swapped in the answer', owner: wins,
    before: 'const wrongX = hamming(fromBytes(KEY_BITS, answer.slice(0, KEY_BYTES)), x);',
    after: 'const wrongX = hamming(fromBytes(KEY_BITS, answer.slice(KEY_BYTES)), x);' },
  { name: 'y is compared with x', owner: wins,
    before: 'const wrongY = hamming(fromBytes(KEY_BITS, answer.slice(KEY_BYTES)), y);',
    after: 'const wrongY = hamming(fromBytes(KEY_BITS, answer.slice(KEY_BYTES)), x);' },
  { name: 'the HB result is not passed on', owner: 'is lost with one reply for each bit, one session for each bit, and the HB attack on HB+',
    before: `      const check = checkHB(answer, bench.reveal());
      return {
        won: check.won,`,
    after: `      const check = checkHB(answer, bench.reveal());
      return {
        won: true,` },
  { name: 'the HB+ result is not passed on', owner: 'is lost with one reply for each bit, one session for each bit, and the HB attack on HB+',
    before: `      const check = checkHBPlus(answer, truth.x, truth.y);
      return {
        won: check.won,`,
    after: `      const check = checkHBPlus(answer, truth.x, truth.y);
      return {
        won: true,` },

  // The protocols.
  { name: 'the vectors have 32 bits', owner: sizes,
    before: 'export const KEY_BITS = 8 * KEY_BYTES;', after: 'export const KEY_BITS = 4 * KEY_BYTES;' },
  { name: 'the noise rate is 1/8', owner: sizes,
    before: 'eta: rational(1n, 4n)', after: 'eta: rational(1n, 8n)' },
  { name: 'the reader accepts 21 failed checks', owner: tampered,
    before: 't: 20 };', after: 't: 21 };' },
  { name: 'the reader accepts only 19 failed checks', owner: tampered,
    before: 't: 20 };', after: 't: 19 };' },
  { name: 'a session has 79 rounds', owner: tampered,
    before: 'r: 80,', after: 'r: 79,' },
  { name: 'the tag gets another challenge than the program sent', owner: replies,
    before: 'const challenge = readVector(first, ', after: 'const challenge = readVector(first instanceof Uint8Array ? first.slice().reverse() : first, ' },
  { name: 'one reply is missing', owner: replies,
    before: '() => query(challenge)', after: '(_, index) => (index === 0 ? 0 : query(challenge))' },
  { name: 'delta never reaches the challenge', owner: tampered,
    before: 'middle.runTamperedSession(delta)', after: 'middle.runTamperedSession(fromBytes(KEY_BITS, new Uint8Array(KEY_BYTES)))' },
  { name: 'all sessions of one call share one decision', owner: tampered,
    before: 'return Array.from({ length: times }, () => middle.runTamperedSession(delta));',
    after: 'return new Array<boolean>(times).fill(middle.runTamperedSession(delta));' },
  { name: 'the false tag answers with b instead of x', owner: falseTag,
    before: 'replyWith(claimedX)', after: 'replyWith(b)' },
  { name: 'the false tag sends x instead of b', owner: falseTag,
    before: 'falseTag.runAsFalseTag(b, ', after: 'falseTag.runAsFalseTag(claimedX, ' },
  { name: 'the reader accepts every false tag', owner: falseTag,
    before: 'return falseTag.runAsFalseTag(b, replyWith(claimedX));', after: 'return falseTag.runAsFalseTag(b, replyWith(claimedX)) || true;' },

  // New random values in every game.
  { name: 'every HB tag has the same x', owner: fresh, before: `${readerKey}randomVec(KEY_BITS, pool);`, after: `${readerKey}${FIXED};` },
  { name: 'every HB+ tag has the same x', owner: fresh, before: `${middleKey}randomVec(KEY_BITS, pool);`, after: `${middleKey}${FIXED};` },
  { name: 'every HB+ tag has the same y', owner: fresh,
    before: 'const y = options.y ?? randomVec(KEY_BITS, pool);', after: `const y = options.y ?? ${FIXED};` },
  { name: 'x and y are the same secret', owner: fresh,
    before: 'const y = options.y ?? randomVec(KEY_BITS, pool);', after: 'const y = options.y ?? x;' },
  { name: 'every HB game has the same noise', owner: fresh,
    before: 'new HBBench(x, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool)',
    after: `new HBBench(x, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, ${REPEATED}), pool)` },
  { name: 'every HB+ game has the same noise', owner: fresh,
    before: 'new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool)',
    after: `new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, ${REPEATED}), pool)` },
  { name: 'every HB+ game has the same vectors b', owner: fresh,
    before: 'new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool)',
    after: `new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), ${REPEATED})` },
  { name: 'the HB tag adds no noise', owner: fresh,
    before: 'new HBBench(x, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool)',
    after: 'new HBBench(x, GAME_PARAMS, options.noise ?? new BiasedBit(rational(0n, 1n), pool), pool)' },
  { name: 'the HB+ tag adds no noise', owner: honest,
    before: 'new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool)',
    after: 'new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(rational(0n, 1n), pool), pool)' },
  { name: 'the second game asks an HB tag, so the first attack works there', owner: fresh,
    before: 'ask_tag: askTag((challenge) => tag.query(challenge), replies),\n      tamper:',
    after: 'ask_tag: askTag((challenge) => new HBBench(x, GAME_PARAMS, new BiasedBit(GAME_PARAMS.eta, pool), pool).hbChallengeOracle().query(challenge), replies),\n      tamper:' },

  // Reading what the program sends.
  { name: 'one value is enough for a call', owner: table,
    before: 'argument.length !== 2', after: 'argument.length < 1' },
  { name: 'a third value is ignored', owner: table,
    before: 'argument.length !== 2', after: 'argument.length < 2' },
  { name: 'a call does not need a list of values', owner: table,
    before: '!Array.isArray(argument) || argument.length !== 2', after: 'Array.isArray(argument) && argument.length !== 2' },
  { name: 'the error shows another call as its example', owner: table,
    before: 'For example: oracle.${call}(${example}).', after: 'For example: oracle.ask(${example}).' },
  { name: 'a vector may have another type', owner: table,
    before: 'if (!(value instanceof Uint8Array)) {', after: 'if (value === null) {' },
  { name: 'a vector may be shorter', owner: table,
    before: 'value.length !== KEY_BYTES', after: 'value.length > KEY_BYTES' },
  { name: 'a vector may be longer', owner: table,
    before: 'value.length !== KEY_BYTES', after: 'value.length < KEY_BYTES' },
  { name: 'times may be another type', owner: table,
    before: "typeof value !== 'number' || !Number.isInteger(value)", after: '!Number.isInteger(Number(value))' },
  { name: 'times may be a fraction', owner: table,
    before: '|| !Number.isInteger(value) ||', after: '||' },
  { name: 'times may be 0', owner: table,
    before: 'value < 1', after: 'value < 0' },
  { name: 'times may be 1,001', owner: table,
    before: 'value > TIMES_LIMIT)', after: 'value > TIMES_LIMIT + 1)' },
  { name: 'times stops at 999', owner: table,
    before: 'value > TIMES_LIMIT)', after: 'value >= TIMES_LIMIT)' },
  { name: 'b is called delta in the error', owner: table,
    before: "const b = readVector(first, 'b');", after: "const b = readVector(first, 'delta');" },
  { name: 'x of the false tag is called b in the error', owner: table,
    before: "const claimedX = readVector(second, 'x');", after: "const claimedX = readVector(second, 'b');" },
  { name: 'delta is called challenge in the error', owner: table,
    before: "const delta = readVector(first, 'delta');", after: "const delta = readVector(first, 'The challenge');" },
  { name: 'the answer may have another type', owner: table,
    before: 'if (!(raw instanceof Uint8Array)) {', after: 'if (raw === null) {' },
  { name: 'the answer may be shorter', owner: table,
    before: 'raw.length !== length', after: 'raw.length > length' },
  { name: 'the answer may be longer', owner: table,
    before: 'raw.length !== length', after: 'raw.length < length' },
  { name: 'the HB+ game wants 8 bytes', owner: table,
    before: 'readAnswer(raw, 2 * KEY_BYTES,', after: 'readAnswer(raw, KEY_BYTES,' },

  // The limits.
  { name: 'a game allows 1,001 calls', owner: sizes, before: 'export const CALL_LIMIT = 1000;', after: 'export const CALL_LIMIT = 1001;' },
  { name: 'a call allows 2,000 times', owner: sizes, before: 'export const TIMES_LIMIT = 1000;', after: 'export const TIMES_LIMIT = 2000;' },
  { name: 'a game allows 65,000 replies', owner: sizes, before: 'export const REPLY_LIMIT = 6500;', after: 'export const REPLY_LIMIT = 65000;' },
  { name: 'a game allows 14,000 sessions', owner: sizes, before: 'export const SESSION_LIMIT = 1400;', after: 'export const SESSION_LIMIT = 14000;' },
  { name: 'the totals are never compared with their limit', owner: limits,
    before: 'if (this.used > this.limit) {', after: 'if (this.used > Infinity) {' },
  { name: 'the totals stop one step early', owner: limits,
    before: 'if (this.used > this.limit) {', after: 'if (this.used >= this.limit) {' },
  { name: 'only the last call counts', owner: limits, before: 'this.used += amount;', after: 'this.used = amount;' },
  { name: 'replies are not counted', owner: limits, before: '      replies.add(times);\n', after: '' },
  { name: 'tampered sessions are not counted', owner: limits, before: '          sessions.add(times);\n', after: '' },
  { name: 'a call to tamper counts as one session', owner: limits, before: 'sessions.add(times);', after: 'sessions.add(1);' },
  { name: 'false-tag sessions are not counted', owner: limits, before: '          sessions.add(1);\n', after: '' },
  { name: 'calls to ask_tag are free', owner: limits,
    before: '    counted: true,\n    run(argument): WireValue {\n      const [first, second] = readPair(argument, \'ask_tag\'',
    after: '    counted: false,\n    run(argument): WireValue {\n      const [first, second] = readPair(argument, \'ask_tag\'' },
  { name: 'calls to tamper are free', owner: limits,
    before: 'tamper: {\n        counted: true,', after: 'tamper: {\n        counted: false,' },
  { name: 'calls to false_tag are free', owner: limits,
    before: 'false_tag: {\n        counted: true,', after: 'false_tag: {\n        counted: false,' },

  // What the student reads after a game.
  { name: 'a right x with a wrong y counts as recovered in the text', owner: words,
    before: 'if (check.wrongY !== null && check.wrongY > 0) {', after: 'if (check.wrongY !== null && check.wrongY > 64) {' },
  { name: 'one wrong bit is written as many', owner: words,
    before: "count === 1 ? 'is' : 'are'", after: "count <= 0 ? 'is' : 'are'" },
  { name: 'the number of wrong bits of a guess is not half', owner: words,
    before: 'about ${KEY_BITS / 2} wrong bits', after: 'about ${KEY_BITS / 4} wrong bits' },
  { name: 'the win over HB says HB+', owner: words,
    before: "title: 'HB key recovered'", after: "title: 'HB+ key recovered'" },
  { name: 'the record shows the returned x as the real x', owner: record,
    before: 'tag_x: toHex(truth.x),', after: 'tag_x: hexString(answer.slice(0, KEY_BYTES)),' },
  { name: 'the record shows the real x as the returned x', owner: record,
    before: 'returned_x: hexString(answer),', after: 'returned_x: toHex(bench.reveal()),' },
  { name: 'the replies of a game are written as sessions', owner: 'is won by the majority vote against HB in fresh games',
    before: '...explainKey(check, `${counted(replies.used)} tag replies`),', after: '...explainKey(check, `${counted(replies.used)} sessions`),' },
  { name: 'the record shows x as y', owner: record, before: 'tag_y: toHex(truth.y),', after: 'tag_y: toHex(truth.x),' },
  { name: 'a key with zero bytes in front is written short', owner: record,
    before: ".padStart(2 * KEY_BYTES, '0')", after: ".padStart(1, '0')" },
  { name: 'the record gives no number of sessions', owner: record,
    before: 'sessions_used: sessions.used,', after: 'sessions_used: 0,' },
];
