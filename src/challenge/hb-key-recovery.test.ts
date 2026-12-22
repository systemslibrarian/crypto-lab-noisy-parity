import { readFileSync } from 'node:fs';
import type { StudentGame, StudentOutcome } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { fromBytes, vec, type Bit, type BitVec } from '../lpn/bits';
import { scriptedNoise } from '../lpn/noise';
import { defaultThreshold } from '../lpn/params';
import { falseReject, majorityError, tamperedAccept } from '../lpn/rates';
import { rational, type Rational } from '../lpn/rational';
import { SeededSource } from '../lpn/seeded';
import {
  CALL_LIMIT,
  GAME_PARAMS,
  KEY_BITS,
  KEY_BYTES,
  REPLY_LIMIT,
  SESSION_LIMIT,
  TIMES_LIMIT,
  checkHB,
  checkHBPlus,
  createManInTheMiddleChallenge,
  createMaliciousReaderChallenge,
  explainKey,
  type HBGameOptions,
} from './hb-key-recovery';

/** Values from a separate Python script. See "computed_with" in the file. */
const load = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../python/fixtures/${name}`, import.meta.url), 'utf8'));
const fixture = load('hb-key-recovery.json') as {
  x: string;
  y: string;
  x_bits: string;
  y_bits: string;
  ask_tag: { challenge: string; noise: string; replies: string }[];
  tamper: { case: string; delta: string; noise: string; failures: number; accepted: boolean }[];
  false_tag: { b: string; b_dot_y: number; accepted: boolean }[];
  rates: {
    majority_error: Record<string, { fraction: string }>;
    honest_session_rejected: { fraction: string };
    tampered_session_accepted: { fraction: string };
  };
};
const table = load('calls-and-answers.json') as {
  calls: { game: GameName; call: string; send: unknown[]; says: string | null }[];
  answers: { game: GameName; answer: unknown; says: string | null }[];
};

type GameName = 'malicious-reader' | 'man-in-the-middle';
type Game = StudentGame<Uint8Array>;
const create: Record<GameName, (options?: HBGameOptions) => Game> = {
  'malicious-reader': createMaliciousReaderChallenge,
  'man-in-the-middle': createManInTheMiddleChallenge,
};

const bytesOf = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const vector = (hex: string): BitVec => fromBytes(KEY_BITS, bytesOf(hex));
const noiseOf = (bits: string) => scriptedNoise(Array.from(bits, (bit) => Number(bit) as Bit));
const [X, Y] = [vector(fixture.x), vector(fixture.y)];
const ZERO = new Uint8Array(KEY_BYTES);
/** In how many bits x and y of the fixture differ, counted in its own bit strings. */
const apart = Array.from(fixture.x_bits).filter((bit, index) => bit !== fixture.y_bits[index]).length;
const both = (x: Uint8Array, y: Uint8Array): Uint8Array => Uint8Array.from([...x, ...y]);

/** Send arguments the way the page's Python runner does. */
const send = async (game: Game, method: string, ...values: unknown[]): Promise<unknown> =>
  game.oracles[method]!(values.length === 1 ? values[0] : values);
const finish = async (game: Game, answer: unknown): Promise<StudentOutcome> => game.finish(game.parseResult(answer));

/* The two attacks, written as the worked Python solutions do them. */
const oneAt = (index: number): Uint8Array => {
  const out = new Uint8Array(KEY_BYTES);
  out[index >> 3] = 0x80 >> (index & 7);
  return out;
};
async function eachBit(measure: (index: number) => Promise<boolean>): Promise<Uint8Array> {
  const out = new Uint8Array(KEY_BYTES);
  for (let index = 0; index < KEY_BITS; index += 1) if (await measure(index)) out[index >> 3]! |= 0x80 >> (index & 7);
  return out;
}
const byMajority = (game: Game, repeats: number): Promise<Uint8Array> => eachBit(async (index) => {
  const replies = await send(game, 'ask_tag', oneAt(index), repeats) as number[];
  return replies.reduce((sum, bit) => sum + bit, 0) > repeats / 2;
});
const byTampering = (game: Game, patience: number): Promise<Uint8Array> => eachBit(async (index) =>
  !(await send(game, 'tamper', oneAt(index), patience) as boolean[]).includes(true));
const byFalseTag = (game: Game, x: Uint8Array): Promise<Uint8Array> => eachBit(async (index) =>
  !(await send(game, 'false_tag', oneAt(index), x)));

describe('HB and HB+ key recovery Challenge', () => {
  it('pins the sizes, the limits and the methods of both games', () => {
    expect({ KEY_BYTES, KEY_BITS, CALL_LIMIT, TIMES_LIMIT, REPLY_LIMIT, SESSION_LIMIT })
      .toEqual({ KEY_BYTES: 8, KEY_BITS: 64, CALL_LIMIT: 1000, TIMES_LIMIT: 1000, REPLY_LIMIT: 6500, SESSION_LIMIT: 1400 });
    expect(GAME_PARAMS).toEqual({ k: 64, r: 80, eta: { num: 1n, den: 4n }, t: 20 });
    // The threshold is the originally proposed one, as in the exhibits.
    expect(GAME_PARAMS.t).toBe(defaultThreshold(GAME_PARAMS.r, GAME_PARAMS.eta));
    expect(Object.keys(createMaliciousReaderChallenge().oracles)).toEqual(['ask_tag']);
    expect(Object.keys(createManInTheMiddleChallenge().oracles)).toEqual(['ask_tag', 'tamper', 'false_tag']);
    // The shared runner stops a game at 1,024 requests, so the lab's own clearer message comes first.
    expect(CALL_LIMIT).toBeLessThan(1024);
  });

  it('sends the tag replies that the fixture gives', async () => {
    for (const { challenge, noise, replies } of fixture.ask_tag) {
      const wanted = Array.from(replies, Number);
      const hb = createMaliciousReaderChallenge({ x: X, noise: noiseOf(noise) });
      expect(await send(hb, 'ask_tag', bytesOf(challenge), wanted.length), challenge).toEqual(wanted);
      // With y = 0 the blinding vector changes nothing, so an HB+ tag replies like an HB tag.
      const plus = createManInTheMiddleChallenge({ x: X, y: vec(KEY_BITS, 0n), noise: noiseOf(noise) });
      expect(await send(plus, 'ask_tag', bytesOf(challenge), wanted.length), challenge).toEqual(wanted);
    }
  });

  it('accepts and rejects the tampered sessions of the fixture', async () => {
    for (const row of fixture.tamper) {
      const game = createManInTheMiddleChallenge({ x: X, y: Y, noise: noiseOf(row.noise) });
      expect(await send(game, 'tamper', bytesOf(row.delta), 1), `${row.case}, ${row.failures} failures`).toEqual([row.accepted]);
    }
    // One call can run several sessions, and each session has its own 80 noise bits.
    const [honest, turned] = [fixture.tamper[0]!, fixture.tamper[8]!];
    const game = createManInTheMiddleChallenge({ x: X, y: Y, noise: noiseOf(honest.noise + turned.noise + honest.noise) });
    expect(await send(game, 'tamper', ZERO, 3)).toEqual([true, false, true]);
  });

  it('accepts and rejects the false tag of the fixture', async () => {
    const x = bytesOf(fixture.x);
    const game = createManInTheMiddleChallenge({ x: X, y: Y, noise: noiseOf('') });
    for (const row of fixture.false_tag) expect(await send(game, 'false_tag', bytesOf(row.b), x), row.b).toBe(row.accepted);
    // With a wrong x about half of the 80 checks fail, so no b is accepted (chance 4 in a million).
    const wrong = Uint8Array.from(x, (byte, index) => (index === 7 ? byte ^ 1 : byte));
    for (const row of fixture.false_tag) expect(await send(game, 'false_tag', bytesOf(row.b), wrong), row.b).toBe(false);
  });

  it('has exactly the error rates that the page and the README name', () => {
    const { eta, r, t } = GAME_PARAMS;
    const fraction = (text: string): Rational => {
      const [num, den] = text.split('/');
      return rational(BigInt(num!), BigInt(den!));
    };
    for (const [n, { fraction: wanted }] of Object.entries(fixture.rates.majority_error)) {
      expect(majorityError(Number(n), eta), n).toEqual(fraction(wanted));
    }
    expect(falseReject(r, t, eta)).toEqual(fraction(fixture.rates.honest_session_rejected.fraction));
    expect(tamperedAccept(r, t, eta)).toEqual(fraction(fixture.rates.tampered_session_accepted.fraction));
  });

  it('is won by the majority vote against HB in fresh games', async () => {
    for (let trial = 0; trial < 2; trial += 1) {
      const game = createMaliciousReaderChallenge();
      expect(await finish(game, await byMajority(game, 101)))
        .toMatchObject({ won: true, title: 'HB key recovered', detail: 'All 64 bits of x are right. Your program used 6,464 tag replies.' });
    }
  });

  it('is won by tampering and then a false tag against HB+ in fresh games', async () => {
    for (let trial = 0; trial < 2; trial += 1) {
      const game = createManInTheMiddleChallenge();
      const x = await byTampering(game, 20);
      expect(await finish(game, both(x, await byFalseTag(game, x))))
        .toMatchObject({ won: true, title: 'HB+ key recovered', detail: expect.stringContaining('used 1,344 sessions and 0 tag replies') });
    }
  }, 30_000);

  it('is lost with one reply for each bit, one session for each bit, and the HB attack on HB+', async () => {
    const reader = createMaliciousReaderChallenge();
    expect(await finish(reader, await byMajority(reader, 1))).toMatchObject({ won: false, title: 'x is not right' });

    const middle = createManInTheMiddleChallenge();
    const x = await byTampering(middle, 1);
    expect(await finish(middle, both(x, await byFalseTag(middle, x)))).toMatchObject({ won: false, title: 'x is not right' });

    // The same program that wins the first game learns nothing about x from an HB+ tag.
    const plus = createManInTheMiddleChallenge();
    expect(await finish(plus, both(await byMajority(plus, 101), ZERO))).toMatchObject({ won: false, title: 'x is not right' });
  }, 30_000);

  it('wins about as often as the calculation says when 15 replies vote on each bit', async () => {
    // Exact: one vote is wrong with 1.730 %, so 1.107 bits are wrong on average and 32.7 % of the
    // games are won. The fixed seeds always give the same 300 games. The bounds are 5 standard deviations.
    const games = 300;
    let won = 0;
    let wrong = 0;
    for (let seed = 1; seed <= games; seed += 1) {
      const game = createMaliciousReaderChallenge({ random: new SeededSource(seed) });
      const outcome = await finish(game, await byMajority(game, 15));
      won += Number(outcome.won);
      wrong += (outcome.record as { wrong_bits_x: number }).wrong_bits_x;
    }
    expect(Math.abs(won - 0.3273 * games)).toBeLessThan(5 * Math.sqrt(games * 0.3273 * 0.6727));
    expect(Math.abs(wrong - 1.107 * games)).toBeLessThan(5 * Math.sqrt(games * 1.107));
  }, 60_000);

  it('makes new keys and new noise for every game', async () => {
    const keys = new Set<string>();
    for (let trial = 0; trial < 3; trial += 1) {
      const hb = (await finish(createMaliciousReaderChallenge(), ZERO)).record as Record<string, string>;
      const plus = (await finish(createManInTheMiddleChallenge(), both(ZERO, ZERO))).record as Record<string, string>;
      for (const key of [hb.tag_x, plus.tag_x, plus.tag_y]) keys.add(key!);
    }
    expect(keys.size).toBe(9);

    // The challenge 0 makes a·x = 0. Then an HB reply is the noise itself: 1 with probability 1/4.
    const ones = async (game: Game): Promise<number> => {
      let sum = 0;
      for (let call = 0; call < 5; call += 1) for (const bit of await send(game, 'ask_tag', ZERO, 1000) as number[]) sum += bit;
      return sum;
    };
    const quarter = await ones(createMaliciousReaderChallenge());
    expect(quarter).toBeGreaterThan(1050);
    expect(quarter).toBeLessThan(1450);
    // An HB+ reply also contains b·y with a new b each time, so it is a fair coin.
    const half = await ones(createManInTheMiddleChallenge());
    expect(half).toBeGreaterThan(2280);
    expect(half).toBeLessThan(2720);

    // Two games with the same keys still differ in every random value that the program can see.
    const quiet = { bit: (): Bit => 0 };
    for (const [what, play] of [
      ['noise of an HB tag', () => send(createMaliciousReaderChallenge({ x: X }), 'ask_tag', ZERO, 300)],
      ['noise of an HB+ tag', () => send(createManInTheMiddleChallenge({ x: X, y: Y }), 'tamper', ZERO, 100)],
      ['b of an HB+ tag', () => send(createManInTheMiddleChallenge({ x: X, y: Y, noise: quiet }), 'ask_tag', ZERO, 300)],
    ] as const) {
      expect(await play(), what).not.toEqual(await play());
    }
  });

  it('rejects an honest HB+ session as often as the exhibits do', async () => {
    // 56 % of 1,000 honest sessions are accepted. The bounds are more than 5 standard deviations away.
    const accepted = (await send(createManInTheMiddleChallenge(), 'tamper', ZERO, 1000) as boolean[]).filter(Boolean).length;
    expect(accepted).toBeGreaterThan(475);
    expect(accepted).toBeLessThan(645);
  });

  it('needs all bits of x, and in HB+ all bits of y too, each on its own', () => {
    const [x, y] = [bytesOf(fixture.x), bytesOf(fixture.y)];
    const flip = (key: Uint8Array, index: number): Uint8Array => key.map((byte, at) => byte ^ oneAt(index)[at]!);
    expect(checkHB(x, X)).toEqual({ wrongX: 0, wrongY: null, won: true });
    expect(checkHBPlus(both(x, y), X, Y)).toEqual({ wrongX: 0, wrongY: 0, won: true });
    for (const index of [0, 7, 8, 63]) {
      expect(checkHB(flip(x, index), X), String(index)).toEqual({ wrongX: 1, wrongY: null, won: false });
      expect(checkHBPlus(both(flip(x, index), y), X, Y), String(index)).toEqual({ wrongX: 1, wrongY: 0, won: false });
      expect(checkHBPlus(both(x, flip(y, index)), X, Y), String(index)).toEqual({ wrongX: 0, wrongY: 1, won: false });
    }
    // Both keys, but in the wrong order.
    expect(checkHBPlus(both(y, x), X, Y)).toEqual({ wrongX: apart, wrongY: apart, won: false });
  });

  it('names the first part of the key that is not right, in plain words', () => {
    const say = (wrongX: number, wrongY: number | null): string => {
      const { title, detail } = explainKey({ wrongX, wrongY, won: wrongX === 0 && !wrongY }, '12 sessions');
      return `${title}: ${detail}`;
    };
    expect(say(0, null)).toBe('HB key recovered: All 64 bits of x are right. Your program used 12 sessions.');
    expect(say(0, 0)).toBe('HB+ key recovered: All 64 bits of x and all 64 bits of y are right. Your program used 12 sessions.');
    expect(say(1, null)).toBe('x is not right: 1 of 64 bits of x is wrong. A key that is only guessed has about 32 wrong bits. Your program used 12 sessions.');
    expect(say(14, 30)).toBe('x is not right: 14 of 64 bits of x are wrong. A key that is only guessed has about 32 wrong bits. Your program used 12 sessions.');
    expect(say(0, 1)).toBe('x is right, but y is not: 1 of 64 bits of y is wrong. Your program used 12 sessions.');
    expect(say(0, 2)).toBe('x is right, but y is not: 2 of 64 bits of y are wrong. Your program used 12 sessions.');
  });

  it('decides the unusual calls and answers in the shared table as the kit does', async () => {
    const real = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(real);
      if (value && typeof value === 'object' && 'bytes' in value) return new Uint8Array(value.bytes as number);
      return value;
    };
    for (const { game: name, call, send: values, says } of table.calls) {
      const game = create[name]();
      const label = `${call}(${JSON.stringify(values)})`;
      if (says === null) await expect(send(game, call, ...values.map(real)), label).resolves.toBeDefined();
      else {
        await expect(send(game, call, ...values.map(real)), label).rejects.toThrow(says);
        // The first broken rule ends the game.
        await expect(send(game, 'ask_tag', ZERO, 1), label).rejects.toThrow('This game has ended');
      }
    }
    for (const { game: name, answer, says } of table.answers) {
      const game = create[name]();
      const label = `${name} ${JSON.stringify(answer)}`;
      if (says === null) expect(game.parseResult(real(answer)), label).toBeInstanceOf(Uint8Array);
      else expect(() => game.parseResult(real(answer)), label).toThrow(says);
    }
  });

  it('ends a game above the limits for replies, sessions and calls, and not one step earlier', async () => {
    for (const name of ['malicious-reader', 'man-in-the-middle'] as const) {
      const game = create[name]();
      for (let call = 0; call < 6; call += 1) await send(game, 'ask_tag', ZERO, 1000);
      await send(game, 'ask_tag', ZERO, 500);
      await expect(send(game, 'ask_tag', ZERO, 1)).rejects.toThrow('One game allows 6,500 tag replies. This call would bring your total to 6,501.');
    }

    const tampered = createManInTheMiddleChallenge();
    await send(tampered, 'tamper', ZERO, 1000);
    await send(tampered, 'false_tag', ZERO, ZERO);
    await send(tampered, 'tamper', ZERO, 399);
    await expect(send(tampered, 'tamper', ZERO, 1)).rejects.toThrow('One game allows 1,400 sessions. This call would bring your total to 1,401.');

    const falseTag = createManInTheMiddleChallenge();
    await send(falseTag, 'tamper', ZERO, 1000);
    await send(falseTag, 'tamper', ZERO, 400);
    await expect(send(falseTag, 'false_tag', ZERO, ZERO)).rejects.toThrow('This call would bring your total to 1,401.');

    for (const [name, method, values] of [
      ['malicious-reader', 'ask_tag', [ZERO, 1]],
      ['man-in-the-middle', 'ask_tag', [ZERO, 1]],
    ] as const) {
      const game = create[name]();
      for (let call = 0; call < CALL_LIMIT; call += 1) await send(game, method, ...values);
      await expect(send(game, method, ...values)).rejects.toThrow('this game allows 1000 oracle calls');
    }
    // Every method of the HB+ game counts as a call.
    const mixed = createManInTheMiddleChallenge();
    for (let call = 0; call < CALL_LIMIT - 2; call += 1) await send(mixed, 'ask_tag', ZERO, 1);
    await send(mixed, 'tamper', ZERO, 1);
    await send(mixed, 'false_tag', ZERO, ZERO);
    await expect(send(mixed, 'tamper', ZERO, 1)).rejects.toThrow('this game allows 1000 oracle calls');
  }, 30_000);

  it('records the returned key, the real key and what the program used', async () => {
    const x = bytesOf(fixture.x);
    const y = bytesOf(fixture.y);
    const hb = createMaliciousReaderChallenge({ x: X });
    await send(hb, 'ask_tag', ZERO, 7);
    expect((await finish(hb, y)).record).toEqual({
      exercise: 'malicious-reader', returned_x: fixture.y, tag_x: fixture.x, wrong_bits_x: apart, replies_used: 7,
    });

    const plus = createManInTheMiddleChallenge({ x: X, y: Y });
    await send(plus, 'ask_tag', ZERO, 5);
    await send(plus, 'tamper', ZERO, 3);
    await send(plus, 'false_tag', ZERO, x);
    expect((await finish(plus, both(y, ZERO))).record).toEqual({
      exercise: 'man-in-the-middle',
      returned_x: fixture.y,
      returned_y: '0000000000000000',
      tag_x: fixture.x,
      tag_y: fixture.y,
      wrong_bits_x: apart,
      wrong_bits_y: Array.from(fixture.y_bits).filter((bit) => bit === '1').length,
      sessions_used: 4,
      replies_used: 5,
    });

    // A key that starts with zero bytes keeps its full length.
    const short = createMaliciousReaderChallenge({ x: vec(KEY_BITS, 5n) });
    expect((await finish(short, ZERO)).record).toMatchObject({ tag_x: '0000000000000005' });
  });
});
