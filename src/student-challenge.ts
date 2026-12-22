import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import middleSolution from '../python/solutions/man_in_the_middle.py?raw';
import readerSolution from '../python/solutions/malicious_reader.py?raw';
import middleStarter from '../python/starters/man_in_the_middle.py?raw';
import readerStarter from '../python/starters/malicious_reader.py?raw';
import {
  CALL_LIMIT,
  GAME_PARAMS,
  KEY_BITS,
  KEY_BYTES,
  REPLY_LIMIT,
  SESSION_LIMIT,
  TIMES_LIMIT,
  createManInTheMiddleChallenge,
  createMaliciousReaderChallenge,
} from './challenge/hb-key-recovery';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return new Uint8Array(8); }';

const number = (value: number): string => value.toLocaleString('en-US');

const ASK_TAG = `oracle.ask_tag(challenge, times) sends the same challenge to the tag "times" times and returns the list of replies, each 0 or 1.`;
const SIZES = `challenge is ${KEY_BYTES} bytes. times is a whole number from 1 to ${number(TIMES_LIMIT)}.`;

// One line for each call: style.css keeps the line breaks.
const READER_API = `def recover(oracle) -> bytes.\n${ASK_TAG}\n${SIZES}`;
const MIDDLE_API = `def recover(oracle) -> bytes.\noracle.tamper(delta, times) runs that many sessions between the tag and the honest reader. In every round it changes the challenge a into a ⊕ delta before the tag gets it. It returns a list: True when the reader accepted.\noracle.false_tag(b, x) runs one session in which you play the tag: you send the same b in every round and the reply a·x without noise, for the x that you give. It returns True when the reader accepted you.\n${ASK_TAG} The HB+ tag also uses a new b for each reply, and you do not see it.\nchallenge, delta, b and x are ${KEY_BYTES} bytes each. times is a whole number from 1 to ${number(TIMES_LIMIT)}.`;

export const maliciousReader: StudentExercise<Uint8Array> = {
  id: 'hb-malicious-reader',
  label: 'Find the key of an HB tag as a malicious reader',
  description:
    'You play a reader that does not follow the rules. You may send any challenge to the tag, and you may send the same one again and again. The noise changes about 1 reply in 4. Find the secret x.',
  inputHint: `Return x as ${KEY_BYTES} bytes. The first bit of x is the highest bit of the first byte. The starter has a function to_bytes() that does this for a list of ${KEY_BITS} bits.`,
  apiHint: READER_API,
  metric: {
    kind: 'recovery',
    explanation: `Success is the share of fresh games you won. A game counts as won only when all ${KEY_BITS} bits of x are right. A program that only guesses wins 1 game in 2^${KEY_BITS}. The result is about this lab’s simulated tag with noise in 1 of 4 replies. It says nothing about a real product.`,
  },
  card: {
    construction: `HB as in tabs 1 to 3, with a secret x of ${KEY_BITS} bits. The tag gets your challenge a and replies z = a·x ⊕ noise. The sign ⊕ is XOR. Here a·x is the parity of a and x: 1 when an odd number of positions hold a 1 in both. The noise is 1 with probability 1/4, so about 1 reply in 4 is changed.`,
    game: `You choose the challenges and get the replies. You win when your ${KEY_BYTES} bytes are the tag’s secret x.`,
    budget: `Up to ${number(REPLY_LIMIT)} replies in one game, and up to ${number(CALL_LIMIT)} calls. You may ask for up to ${number(TIMES_LIMIT)} replies in one call.`,
    predict: `Before you run anything: if you use only one reply for each bit of x, how many of the ${KEY_BITS} bits do you expect to be wrong? How many replies for each bit do you need to win nearly every game?`,
    links: [{ href: 'https://doi.org/10.1007/3-540-45682-1_4', label: 'Hopper and Blum (2001): the paper that introduced HB' }],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: readerStarter, apiHint: READER_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: readerSolution,
    title: 'Ask for one bit at a time and let 101 replies vote',
    prediction:
      'Every fresh game is won: 100% success. The calculated chance of losing a game is about 2 in a million. With REPEATS = 15 you win about 33% of the games. With REPEATS = 1 about 16 bits are wrong and you win none.',
    explanation:
      'A challenge with a single 1 makes a·x equal to one bit of x. The bit is the same in every reply, but the noise is new each time. So the true bit comes back in about 3 of 4 replies, and a majority vote finds it. A vote over 101 replies is wrong with probability 3.3 × 10^-8. HB+ stops this attack. An HB+ tag adds b·y to every reply, with a new random b each time. Then every reply is a fair coin for you, and a vote finds nothing. You can test this with ask_tag() in the second exercise.',
  },
  createGame: () => createMaliciousReaderChallenge(),
};

export const manInTheMiddle: StudentExercise<Uint8Array> = {
  id: 'hb-plus-man-in-the-middle',
  label: 'Find the key of an HB+ tag as a man in the middle',
  description:
    'You stand between an HB+ tag and its honest reader. You can change every challenge on its way to the tag, and you see whether the reader accepts the tag. Find the secret x first. Then play a false tag and find the second secret y.',
  inputHint: `Return ${2 * KEY_BYTES} bytes: x (${KEY_BYTES} bytes), then y (${KEY_BYTES} bytes). The first bit of each secret is the highest bit of its first byte.`,
  apiHint: MIDDLE_API,
  metric: {
    kind: 'recovery',
    explanation: `Success is the share of fresh games you won. A game counts as won only when all ${KEY_BITS} bits of x and all ${KEY_BITS} bits of y are right. A program that only guesses wins 1 game in 2^${2 * KEY_BITS}. The result is about this lab’s simulated tag and reader. It says nothing about a real product.`,
  },
  card: {
    construction: `HB+ as in tabs 1, 4 and 5, with two secrets x and y of ${KEY_BITS} bits each. In every round the tag sends a new random b, the reader sends a, and the tag replies z = a·x ⊕ b·y ⊕ noise. The reader knows x and y and checks that z = a·x ⊕ b·y. A session has ${GAME_PARAMS.r} rounds. The reader accepts when at most ${GAME_PARAMS.t} of its ${GAME_PARAMS.r} checks fail. The noise alone breaks this limit in 44% of the honest sessions.`,
    game: 'You choose delta (δ in tab 5), the change to every challenge, and see only whether the reader accepted. When you know x, you can answer the reader yourself as a false tag. You win when x and y are both right. The tag also answers ask_tag(), so you can run your program from the first exercise here.',
    budget: `Up to ${number(SESSION_LIMIT)} sessions in one game, tamper() and false_tag() together. Also up to ${number(REPLY_LIMIT)} replies from ask_tag() and ${number(CALL_LIMIT)} calls.`,
    predict:
      'Before you run anything: what does one accepted session tell you about a bit of x? What does one rejected session tell you? How often do you win if you use only one session for each bit?',
    links: [
      { href: 'https://doi.org/10.1007/11535218_18', label: 'Juels and Weis (2005): the paper that introduced HB+' },
      { href: 'https://eprint.iacr.org/2005/237', label: 'Gilbert, Robshaw and Sibert (2005): the active attack against HB+' },
    ],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: middleStarter, apiHint: MIDDLE_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: middleSolution,
    title: 'One accepted session shows a 0, and then a false tag finds y',
    prediction:
      'Every fresh game is won: 100% success. The calculated chance of losing a game is about 2 in a million. With PATIENCE = 4 you win about 30% of the games. With PATIENCE = 1 about 14 bits of x are wrong and you win none.',
    explanation:
      'Let delta have a single 1. If the bit of x at this position is 1, the change turns every reply around. Then about 60 of the 80 checks fail, and the reader accepts only about 1 session in 10^20. If the bit is 0, nothing changes, and the reader accepts 56% of the sessions. So one accepted session is enough to know that the bit is 0. One rejected session is not enough, and only 20 rejected sessions in a row are read as a 1. A majority vote is a bad rule here, because the reader rejects 44% of the honest sessions too. After this you know x, and a false tag can answer a·x without noise. Then the reader’s decision shows the bit b·y. HB+ has no check that the tag received the challenge that the reader sent. Its security proof does not cover an attacker who changes messages between them.',
  },
  createGame: () => createManInTheMiddleChallenge(),
};

const QUICK_REFERENCE =
  'Keep the name <code>recover</code> and its parameter <code>oracle</code>. <code>recover(oracle)</code> returns bytes: <code>x</code> (8 bytes) in the first exercise, and <code>x</code> and then <code>y</code> (16 bytes together) in the second.';

export function mountNoisyParityChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  const workspace = mountStudentWorkspace(panel, {
    exercises: [maliciousReader, manInTheMiddle],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover the secret key of a simulated tag, first from HB and then from HB+.',
    intro:
      'A tag is a small chip that shows a reader that it knows a secret key. In tabs 3 and 5 the lab breaks HB and HB+ for you. Here you write both attacks yourself in Python and measure how often they work. The tag adds noise to its replies, so a single reply can be wrong, and you must decide how often you repeat a question.',
    rules: `Every game makes a new tag with new random secrets of ${KEY_BITS} bits. You win a game only when every bit is right. One wrong bit loses the game, so the error for each bit must be very small. An exception, a wrong return type or a timeout stops the run as an error. It is never counted as a win.`,
    runtimeHint:
      'Every game starts your program again from the beginning, with a new tag. Your Python, the tag and the reader all run inside this page. No network and no radio is used. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean. If this happens on a slow computer, use the Python kit. It has no time limit.',
    traceHint: 'This shows what your program asked, what it received, and how many bits of the key are wrong. A long list of calls scrolls inside its own box.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Calculate the chance that a majority vote over n replies is wrong, for n = 1, 15 and 101. Each reply is wrong with probability 1/4.',
        `Raise the chance that one vote is right to the power ${KEY_BITS}. This is the chance that the whole key is right. For n = 15 you should get about 33%.`,
        'Write the first attack. Measure 20 games with 15 replies for each bit and compare the result with your calculation.',
        'Choose the second exercise. Run your first attack against the HB+ tag, and add bytes(8) to the return value in place of y. Explain why every reply is now a fair coin.',
        'Write the second attack. Explain why one accepted session is enough to know a bit of x, and why one rejected session is not.',
      ],
      handIn: 'Hand in your two programs, your calculation, the exported results and three sentences that answer the last two steps.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'noisy-parity-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'noisy-parity-challenge.json',
  });
  // The shared quick reference describes return values of other labs. Here recover() returns the secrets.
  for (const item of panel.querySelectorAll('#student-python-reference li')) {
    if (item.textContent?.includes('serialized bytes')) item.innerHTML = QUICK_REFERENCE;
  }
  // The shared panel names the box with the printed text like the section around it.
  // Screen readers list both, so give the box a name of its own.
  const printed = panel.querySelector('#student-output');
  printed?.removeAttribute('aria-labelledby');
  printed?.setAttribute('aria-label', 'Printed text');
  // One game can make hundreds of calls. The list of calls scrolls inside its own box (style.css),
  // so that the solution and the kit below it stay near. The attributes make it work with a keyboard.
  const calls = panel.querySelector('#student-trace');
  calls?.setAttribute('tabindex', '0');
  calls?.setAttribute('role', 'region');
  calls?.setAttribute('aria-label', 'Calls in the last game');
  return workspace;
}
