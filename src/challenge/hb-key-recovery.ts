/**
 * Challenge games: recover the secret key of this lab's own simulated tag.
 *
 * In the first game the student is the malicious reader of exhibit 3 and attacks an HB tag. In
 * the second game the student attacks HB+: first as the man in the middle of exhibit 5, then as
 * the false tag. The second game also keeps the malicious reader's position from exhibit 4, so
 * that students can measure that the first attack fails against HB+.
 *
 * The tags, the reader, the noise and the comparison of the keys are the lab's own code. Nothing
 * here re-implements them. This file holds only the limits, the reading of the arguments and the
 * words that explain a result.
 */

import {
  createBudgetedGame,
  hexString,
  type KitJudgement,
  type KitMethod,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { replyWith } from '../attack/false-tag';
import { HBBench, HBPlusBench } from '../lpn/bench';
import { fromBytes, hamming, type BitVec } from '../lpn/bits';
import { BiasedBit, RandomPool, randomVec, webCryptoSource, type NoiseSource, type RandomSource } from '../lpn/noise';
import type { Params } from '../lpn/params';
import { rational } from '../lpn/rational';

/** Length of x, y, b, δ and every challenge, in bytes and in bits. */
export const KEY_BYTES = 8;
export const KEY_BITS = 8 * KEY_BYTES;
/** The noise, the rounds and the threshold are the ones that the exhibits start with. */
export const GAME_PARAMS: Params = { k: KEY_BITS, r: 80, eta: rational(1n, 4n), t: 20 };

/** Oracle calls in one game, over all methods. */
export const CALL_LIMIT = 1000;
/** The largest `times` in one call. */
export const TIMES_LIMIT = 1000;
/** Replies that a tag gives in one game. */
export const REPLY_LIMIT = 6500;
/** HB+ sessions in one game, tampered sessions and false-tag sessions together. */
export const SESSION_LIMIT = 1400;

const counted = (value: number): string => value.toLocaleString('en-US');

/** Fixed values for tests. A real game leaves every one of them out. */
export interface HBGameOptions {
  readonly x?: BitVec;
  readonly y?: BitVec;
  readonly noise?: NoiseSource;
  readonly random?: RandomSource;
}

/* ---------- Reading what the program sends ---------- */

function readVector(value: unknown, name: string): BitVec {
  if (!(value instanceof Uint8Array)) {
    throw new Error(`${name} must be ${KEY_BYTES} bytes, for example bytes(${KEY_BYTES}). Your program sent another type.`);
  }
  if (value.length !== KEY_BYTES) throw new Error(`${name} must be ${KEY_BYTES} bytes, and you sent ${value.length}.`);
  return fromBytes(KEY_BITS, value);
}

function readTimes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > TIMES_LIMIT) {
    throw new Error(`The number of times must be a whole number from 1 to ${counted(TIMES_LIMIT)}.`);
  }
  return value;
}

function readPair(argument: unknown, call: string, names: string, example: string): readonly [unknown, unknown] {
  if (!Array.isArray(argument) || argument.length !== 2) {
    throw new Error(`oracle.${call}() needs two values, ${names}. For example: oracle.${call}(${example}).`);
  }
  return [argument[0], argument[1]];
}

/** Adds up what one game has used and ends the game above the limit. */
class Tally {
  used = 0;
  constructor(private readonly limit: number, private readonly unit: string) {}
  add(amount: number): void {
    this.used += amount;
    if (this.used > this.limit) {
      throw new Error(`One game allows ${counted(this.limit)} ${this.unit}. This call would bring your total to ${counted(this.used)}.`);
    }
  }
}

/** The malicious reader's position: one challenge, sent `times` times, and the tag's replies. */
function askTag(query: (challenge: BitVec) => number, replies: Tally): KitMethod {
  return {
    counted: true,
    run(argument): WireValue {
      const [first, second] = readPair(argument, 'ask_tag', 'a challenge and a number of times', 'bytes(8), 5');
      const challenge = readVector(first, 'The challenge');
      const times = readTimes(second);
      replies.add(times);
      return Array.from({ length: times }, () => query(challenge));
    },
  };
}

/* ---------- Judging the answer ---------- */

function readAnswer(raw: unknown, length: number, shape: string): Uint8Array {
  if (!(raw instanceof Uint8Array)) {
    throw new Error(`recover(oracle) must return ${shape}. Your program returned another type. Turn a list of bits into bytes first.`);
  }
  if (raw.length !== length) throw new Error(`recover(oracle) must return ${shape}, and you returned ${raw.length}.`);
  return raw;
}

/** How many of the returned bits differ from the tag's key. */
export interface KeyCheck {
  readonly wrongX: number;
  /** Only HB+ has a second secret. */
  readonly wrongY: number | null;
  readonly won: boolean;
}

export function checkHB(answer: Uint8Array, x: BitVec): KeyCheck {
  const wrongX = hamming(fromBytes(KEY_BITS, answer), x);
  return { wrongX, wrongY: null, won: wrongX === 0 };
}

export function checkHBPlus(answer: Uint8Array, x: BitVec, y: BitVec): KeyCheck {
  const wrongX = hamming(fromBytes(KEY_BITS, answer.slice(0, KEY_BYTES)), x);
  const wrongY = hamming(fromBytes(KEY_BITS, answer.slice(KEY_BYTES)), y);
  return { wrongX, wrongY, won: wrongX === 0 && wrongY === 0 };
}

const wrongBits = (count: number, name: string): string =>
  `${count} of ${KEY_BITS} bits of ${name} ${count === 1 ? 'is' : 'are'} wrong`;

/** Say what happened in plain words, naming the first part of the key that is not right. */
export function explainKey(check: KeyCheck, used: string): { readonly title: string; readonly detail: string } {
  if (check.wrongX > 0) {
    return {
      title: 'x is not right',
      detail: `${wrongBits(check.wrongX, 'x')}. A key that is only guessed has about ${KEY_BITS / 2} wrong bits. Your program used ${used}.`,
    };
  }
  if (check.wrongY !== null && check.wrongY > 0) {
    return {
      title: 'x is right, but y is not',
      detail: `${wrongBits(check.wrongY, 'y')}. Your program used ${used}.`,
    };
  }
  return check.wrongY === null
    ? { title: 'HB key recovered', detail: `All ${KEY_BITS} bits of x are right. Your program used ${used}.` }
    : { title: 'HB+ key recovered', detail: `All ${KEY_BITS} bits of x and all ${KEY_BITS} bits of y are right. Your program used ${used}.` };
}

const toHex = (key: BitVec): string => key.v.toString(16).padStart(2 * KEY_BYTES, '0');

/* ---------- The two games ---------- */

/** One fresh HB tag. The program is a malicious reader and returns x. */
export function createMaliciousReaderChallenge(options: HBGameOptions = {}): StudentGame<Uint8Array> {
  const pool = new RandomPool(options.random ?? webCryptoSource);
  const x = options.x ?? randomVec(KEY_BITS, pool);
  const bench = new HBBench(x, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool);
  const tag = bench.hbChallengeOracle();
  const replies = new Tally(REPLY_LIMIT, 'tag replies');

  return createBudgetedGame<Uint8Array>({
    budget: CALL_LIMIT,
    methods: { ask_tag: askTag((challenge) => tag.query(challenge), replies) },
    parseResult: (raw) => readAnswer(raw, KEY_BYTES, `x as ${KEY_BYTES} bytes`),
    judge(answer): KitJudgement {
      const check = checkHB(answer, bench.reveal());
      return {
        won: check.won,
        ...explainKey(check, `${counted(replies.used)} tag replies`),
        record: {
          exercise: 'malicious-reader',
          returned_x: hexString(answer),
          tag_x: toHex(bench.reveal()),
          wrong_bits_x: check.wrongX,
          replies_used: replies.used,
        },
      };
    },
  });
}

/** One fresh HB+ tag and its honest reader. The program stands between them and returns x and y. */
export function createManInTheMiddleChallenge(options: HBGameOptions = {}): StudentGame<Uint8Array> {
  const pool = new RandomPool(options.random ?? webCryptoSource);
  const x = options.x ?? randomVec(KEY_BITS, pool);
  const y = options.y ?? randomVec(KEY_BITS, pool);
  const bench = new HBPlusBench(x, y, GAME_PARAMS, options.noise ?? new BiasedBit(GAME_PARAMS.eta, pool), pool);
  const tag = bench.hbStyleChallengeOracle();
  const middle = bench.mitmOracle();
  const falseTag = bench.falseTagOracle();
  const replies = new Tally(REPLY_LIMIT, 'tag replies');
  const sessions = new Tally(SESSION_LIMIT, 'sessions');

  return createBudgetedGame<Uint8Array>({
    budget: CALL_LIMIT,
    methods: {
      ask_tag: askTag((challenge) => tag.query(challenge), replies),
      tamper: {
        counted: true,
        run(argument): WireValue {
          const [first, second] = readPair(argument, 'tamper', 'delta and a number of times', 'bytes(8), 5');
          const delta = readVector(first, 'delta');
          const times = readTimes(second);
          sessions.add(times);
          return Array.from({ length: times }, () => middle.runTamperedSession(delta));
        },
      },
      false_tag: {
        counted: true,
        run(argument): WireValue {
          const [first, second] = readPair(argument, 'false_tag', 'b and x', 'bytes(8), bytes(8)');
          const b = readVector(first, 'b');
          const claimedX = readVector(second, 'x');
          sessions.add(1);
          return falseTag.runAsFalseTag(b, replyWith(claimedX));
        },
      },
    },
    parseResult: (raw) => readAnswer(raw, 2 * KEY_BYTES, `x and then y as ${2 * KEY_BYTES} bytes`),
    judge(answer): KitJudgement {
      const truth = bench.reveal();
      const check = checkHBPlus(answer, truth.x, truth.y);
      return {
        won: check.won,
        ...explainKey(check, `${counted(sessions.used)} sessions and ${counted(replies.used)} tag replies`),
        record: {
          exercise: 'man-in-the-middle',
          returned_x: hexString(answer.slice(0, KEY_BYTES)),
          returned_y: hexString(answer.slice(KEY_BYTES)),
          tag_x: toHex(truth.x),
          tag_y: toHex(truth.y),
          wrong_bits_x: check.wrongX,
          wrong_bits_y: check.wrongY ?? 0,
          sessions_used: sessions.used,
          replies_used: replies.used,
        },
      };
    },
  });
}
