"""The Noisy Parity games: an HB tag and an HB+ tag, each with a fresh secret key.

In the game malicious-reader you may ask an HB tag many times, up to a limit.
In the game man-in-the-middle you stand between an HB+ tag and its honest reader.
Your job is to find the secret key from the noisy answers.

This file is a separate Python version of the games on the page. It has the same rules and
limits and uses only the Python standard library.
"""

import secrets
from collections import namedtuple

EXERCISES = ("malicious-reader", "man-in-the-middle")

KEY_BYTES = 8
KEY_BITS = 8 * KEY_BYTES
ROUNDS = 80  # rounds in one HB+ session
THRESHOLD = 20  # the reader accepts when at most this many checks fail
CALL_LIMIT = 1000
TIMES_LIMIT = 1000
REPLY_LIMIT = 6500
SESSION_LIMIT = 1400

Result = namedtuple("Result", "won title detail")


def dot(a, x):
    """a.x: 1 when an odd number of positions hold a 1 in both vectors."""
    return (a & x).bit_count() & 1


def noise_bit():
    """1 with probability 1/4, otherwise 0: two random bits are both 0 in one of four cases."""
    return int(secrets.randbits(2) == 0)


def random_vector():
    return secrets.randbits(KEY_BITS)


# ---------- The two protocols ----------


def hb_reply(x, challenge, noise):
    """The HB tag: z = a.x XOR noise. In Python, ^ is XOR."""
    return dot(challenge, x) ^ noise()


def hb_plus_reply(x, y, challenge, blinding, noise):
    """The HB+ tag: z = a.x XOR b.y XOR noise."""
    return dot(challenge, x) ^ dot(blinding, y) ^ noise()


def tampered_session(x, y, delta, noise):
    """One HB+ session in which every challenge a becomes a XOR delta on its way to the tag."""
    failures = 0
    for _ in range(ROUNDS):
        b = random_vector()  # tag -> reader
        a = random_vector()  # reader -> tag, but the tag receives a XOR delta
        z = hb_plus_reply(x, y, a ^ delta, b, noise)
        failures += z != (dot(a, x) ^ dot(b, y))  # the reader checks with the a that it sent
    return failures <= THRESHOLD


def false_tag_session(x, y, b, claimed_x):
    """One HB+ session in which you play the tag: always the same b, and z = a.claimed_x without noise."""
    failures = 0
    for _ in range(ROUNDS):
        a = random_vector()
        z = dot(a, claimed_x)
        failures += z != (dot(a, x) ^ dot(b, y))
    return failures <= THRESHOLD


# ---------- Reading what your program sends ----------


def read_pair(arguments, call, names, example):
    values = arguments[0] if len(arguments) == 1 else arguments
    if not isinstance(values, (list, tuple)) or len(values) != 2:
        raise ValueError(f"oracle.{call}() needs two values, {names}. For example: oracle.{call}({example}).")
    return values


def read_vector(value, name):
    if not isinstance(value, bytes):
        raise TypeError(f"{name} must be {KEY_BYTES} bytes, for example bytes({KEY_BYTES}). Your program sent another type.")
    if len(value) != KEY_BYTES:
        raise ValueError(f"{name} must be {KEY_BYTES} bytes, and you sent {len(value)}.")
    return int.from_bytes(value, "big")


def read_times(value):
    if isinstance(value, float) and value.is_integer():  # the page sends 5.0 as 5
        value = int(value)
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= TIMES_LIMIT:
        raise ValueError(f"The number of times must be a whole number from 1 to {TIMES_LIMIT:,}.")
    return value


def read_answer(value, length, shape):
    if not isinstance(value, bytes):
        raise TypeError(f"recover(oracle) must return {shape}. Your program returned another type. Turn a list of bits into bytes first.")
    if len(value) != length:
        raise ValueError(f"recover(oracle) must return {shape}, and you returned {len(value)}.")
    return value


# ---------- Judging the answer ----------


def wrong_bits(answer, key):
    return (int.from_bytes(answer, "big") ^ key).bit_count()


def explain(wrong_x, wrong_y, used):
    """Name the first part of the key that is not right. HB has no y, so wrong_y is None there."""

    def count(wrong, name):
        return f"{wrong} of {KEY_BITS} bits of {name} {'is' if wrong == 1 else 'are'} wrong"

    if wrong_x:
        guess = f"A key that is only guessed has about {KEY_BITS // 2} wrong bits."
        return Result(False, "x is not right", f"{count(wrong_x, 'x')}. {guess} Your program used {used}.")
    if wrong_y:
        return Result(False, "x is right, but y is not", f"{count(wrong_y, 'y')}. Your program used {used}.")
    if wrong_y is None:
        return Result(True, "HB key recovered", f"All {KEY_BITS} bits of x are right. Your program used {used}.")
    both = f"All {KEY_BITS} bits of x and all {KEY_BITS} bits of y are right."
    return Result(True, "HB+ key recovered", f"{both} Your program used {used}.")


# ---------- The two games ----------


class HBGame:
    """malicious-reader: your program receives this object as `oracle`."""

    def __init__(self, x=None, noise=noise_bit):
        self._x = random_vector() if x is None else x
        self._noise = noise
        self._calls = 0
        self._replies = 0

    def _count_call(self, name):
        self._calls += 1
        if self._calls > CALL_LIMIT:
            raise RuntimeError(
                f"Over budget: this game allows {CALL_LIMIT} oracle calls, and your program made call number "
                f"{self._calls} (oracle.{name}). The game ends as an error, never a win."
            )

    def _reply(self, challenge):
        return hb_reply(self._x, challenge, self._noise)

    def ask_tag(self, *arguments):
        """ask_tag(challenge, times): send one challenge `times` times and get the list of replies."""
        self._count_call("ask_tag")
        first, second = read_pair(arguments, "ask_tag", "a challenge and a number of times", "bytes(8), 5")
        challenge = read_vector(first, "The challenge")
        times = read_times(second)
        self._replies += times
        if self._replies > REPLY_LIMIT:
            raise RuntimeError(f"One game allows {REPLY_LIMIT:,} tag replies. This call would bring your total to {self._replies:,}.")
        return [self._reply(challenge) for _ in range(times)]

    def finish(self, answer):
        answer = read_answer(answer, KEY_BYTES, f"x as {KEY_BYTES} bytes")
        return explain(wrong_bits(answer, self._x), None, f"{self._replies:,} tag replies")


class HBPlusGame(HBGame):
    """man-in-the-middle: your program receives this object as `oracle`."""

    def __init__(self, x=None, y=None, noise=noise_bit):
        super().__init__(x, noise)
        self._y = random_vector() if y is None else y
        self._sessions = 0

    def _reply(self, challenge):
        # The HB+ tag chooses a new blinding vector b for every reply.
        return hb_plus_reply(self._x, self._y, challenge, random_vector(), self._noise)

    def _count_sessions(self, number):
        self._sessions += number
        if self._sessions > SESSION_LIMIT:
            raise RuntimeError(f"One game allows {SESSION_LIMIT:,} sessions. This call would bring your total to {self._sessions:,}.")

    def tamper(self, *arguments):
        """tamper(delta, times): change every challenge by delta in `times` sessions. True means accepted."""
        self._count_call("tamper")
        first, second = read_pair(arguments, "tamper", "delta and a number of times", "bytes(8), 5")
        delta = read_vector(first, "delta")
        times = read_times(second)
        self._count_sessions(times)
        return [tampered_session(self._x, self._y, delta, self._noise) for _ in range(times)]

    def false_tag(self, *arguments):
        """false_tag(b, x): play the tag in one session. True means that the reader accepted you."""
        self._count_call("false_tag")
        first, second = read_pair(arguments, "false_tag", "b and x", "bytes(8), bytes(8)")
        b = read_vector(first, "b")
        claimed_x = read_vector(second, "x")
        self._count_sessions(1)
        return false_tag_session(self._x, self._y, b, claimed_x)

    def finish(self, answer):
        answer = read_answer(answer, 2 * KEY_BYTES, f"x and then y as {2 * KEY_BYTES} bytes")
        wrong_x = wrong_bits(answer[:KEY_BYTES], self._x)
        wrong_y = wrong_bits(answer[KEY_BYTES:], self._y)
        return explain(wrong_x, wrong_y, f"{self._sessions:,} sessions and {self._replies:,} tag replies")


def create_game(exercise):
    if exercise not in EXERCISES:
        raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
    return HBGame() if exercise == "malicious-reader" else HBPlusGame()
