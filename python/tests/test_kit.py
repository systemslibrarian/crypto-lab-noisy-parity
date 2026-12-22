"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import contextlib
import io
import json
import subprocess
import sys
import unittest
from fractions import Fraction
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402


def load(name):
    return json.loads((ROOT / "fixtures" / name).read_text(encoding="utf-8"))


FIXTURE = load("hb-key-recovery.json")
TABLE = load("calls-and-answers.json")
X_BYTES, Y_BYTES = bytes.fromhex(FIXTURE["x"]), bytes.fromhex(FIXTURE["y"])
X, Y = int(FIXTURE["x"], 16), int(FIXTURE["y"], 16)
READER, MIDDLE = oracle.EXERCISES
ZERO = bytes(8)


def scripted(bits):
    """Noise that a test chooses, one character for each bit."""
    values = iter(bits)
    return lambda: int(next(values))


def decode(value):
    """The table writes bytes(8) as {"bytes": 8}."""
    if isinstance(value, list):
        return [decode(item) for item in value]
    if isinstance(value, dict) and "bytes" in value:
        return bytes(value["bytes"])
    return value


def program(name, old="", new=""):
    """Load a program of the kit. With `old` and `new`, change it first, as the control does."""
    path = ROOT / name
    if not old:
        return run_game.load_program(path)()
    source = path.read_text(encoding="utf-8")
    assert source.count(old) == 1, old
    space = {}
    exec(source.replace(old, new), space)
    return space["recover"]


def play(recover, exercise, game=None):
    """Play one game without showing what the program prints."""
    with contextlib.redirect_stdout(io.StringIO()):
        with mock.patch.object(oracle, "create_game", return_value=game) if game else contextlib.nullcontext():
            return run_game.play(recover, exercise)


class ProtocolTests(unittest.TestCase):
    def test_the_limits_are_those_of_the_page(self):
        self.assertEqual((oracle.KEY_BYTES, oracle.ROUNDS, oracle.THRESHOLD), (8, 80, 20))
        self.assertEqual((oracle.CALL_LIMIT, oracle.TIMES_LIMIT, oracle.REPLY_LIMIT, oracle.SESSION_LIMIT), (1000, 1000, 6500, 1400))
        self.assertEqual(oracle.EXERCISES, ("malicious-reader", "man-in-the-middle"))

    def test_the_tags_give_the_replies_of_the_fixture(self):
        for row in FIXTURE["ask_tag"]:
            challenge, wanted = bytes.fromhex(row["challenge"]), [int(bit) for bit in row["replies"]]
            hb = oracle.HBGame(X, scripted(row["noise"]))
            self.assertEqual(hb.ask_tag(challenge, len(wanted)), wanted)
            # With y = 0 the vector b changes nothing, so an HB+ tag replies like an HB tag.
            plus = oracle.HBPlusGame(X, 0, scripted(row["noise"]))
            self.assertEqual(plus.ask_tag(challenge, len(wanted)), wanted)

    def test_the_reader_decides_the_tampered_sessions_as_the_fixture(self):
        for row in FIXTURE["tamper"]:
            game = oracle.HBPlusGame(X, Y, scripted(row["noise"]))
            self.assertEqual(game.tamper(bytes.fromhex(row["delta"]), 1), [row["accepted"]], (row["case"], row["failures"]))

    def test_the_reader_decides_the_false_tag_as_the_fixture(self):
        game = oracle.HBPlusGame(X, Y)
        wrong_x = bytes([*X_BYTES[:7], X_BYTES[7] ^ 1])
        for row in FIXTURE["false_tag"]:
            b = bytes.fromhex(row["b"])
            self.assertIs(game.false_tag(b, X_BYTES), row["accepted"], row["b"])
            # With a wrong x about half of the 80 checks fail. The chance of 20 or fewer is 4 in a million.
            self.assertIs(game.false_tag(b, wrong_x), False, row["b"])

    def test_the_noise_has_the_rate_of_the_fixture(self):
        rate = float(Fraction(FIXTURE["rates"]["majority_error"]["1"]["fraction"]))  # one vote: the noise itself
        ones = sum(oracle.noise_bit() for _ in range(20_000))
        self.assertLess(abs(ones - 20_000 * rate), 400)  # 6.5 standard deviations
        # An HB+ reply also contains b·y with a new b each time, so it is a fair coin.
        replies = oracle.HBPlusGame().ask_tag(ZERO, 1000)
        self.assertLess(abs(sum(replies) - 500), 100)  # 6.3 standard deviations
        # 56% of the honest sessions are accepted.
        accepted = sum(oracle.HBPlusGame().tamper(ZERO, 500))
        share = 1 - float(Fraction(FIXTURE["rates"]["honest_session_rejected"]["fraction"]))
        self.assertLess(abs(accepted - 500 * share), 70)  # 6.3 standard deviations


class GameTests(unittest.TestCase):
    def test_every_part_of_the_key_must_be_right(self):
        for index in (0, 7, 8, 63):
            wrong = 1 << (63 - index)
            changed = lambda key: (key ^ wrong).to_bytes(8, "big")  # noqa: E731
            self.assertFalse(oracle.HBGame(X).finish(changed(X)).won)
            plus = oracle.HBPlusGame(X, Y)
            self.assertEqual(plus.finish(changed(X) + Y_BYTES)[:2], (False, "x is not right"))
            self.assertEqual(plus.finish(X_BYTES + changed(Y))[:2], (False, "x is right, but y is not"))
        self.assertTrue(oracle.HBGame(X).finish(X_BYTES).won)
        self.assertTrue(oracle.HBPlusGame(X, Y).finish(X_BYTES + Y_BYTES).won)
        self.assertFalse(oracle.HBPlusGame(X, Y).finish(Y_BYTES + X_BYTES).won)

    def test_the_result_says_in_plain_words_what_happened(self):
        guess = " A key that is only guessed has about 32 wrong bits."
        for wrong_x, wrong_y, title, detail in (
            (0, None, "HB key recovered", "All 64 bits of x are right."),
            (0, 0, "HB+ key recovered", "All 64 bits of x and all 64 bits of y are right."),
            (1, None, "x is not right", "1 of 64 bits of x is wrong." + guess),
            (14, 30, "x is not right", "14 of 64 bits of x are wrong." + guess),
            (0, 1, "x is right, but y is not", "1 of 64 bits of y is wrong."),
            (0, 2, "x is right, but y is not", "2 of 64 bits of y are wrong."),
        ):
            result = oracle.explain(wrong_x, wrong_y, "12 sessions")
            self.assertEqual((result.title, result.detail), (title, detail + " Your program used 12 sessions."))
            self.assertEqual(result.won, "recovered" in title)

    def test_the_result_counts_replies_and_sessions(self):
        game = oracle.HBPlusGame(X, Y)
        game.ask_tag(ZERO, 1000), game.ask_tag(ZERO, 5), game.tamper(ZERO, 3), game.false_tag(ZERO, ZERO)
        self.assertIn("Your program used 4 sessions and 1,005 tag replies.", game.finish(bytes(16)).detail)

    def test_every_game_has_new_secrets(self):
        games = [oracle.create_game(name) for name in (READER, MIDDLE) for _ in range(4)]
        secrets_used = [game._x for game in games] + [game._y for game in games[4:]]
        self.assertEqual(len(set(secrets_used)), 12)
        with self.assertRaisesRegex(ValueError, "choose one of"):
            oracle.create_game("other")


class SameAsThePageTests(unittest.TestCase):
    """What your program can do is the same here and on the page."""

    def test_unusual_calls_are_decided_by_the_table_of_the_page(self):
        for row in TABLE["calls"]:
            # A tuple works like a list, as on the page.
            for as_list in (decode, lambda value: tuple(decode(value)) if isinstance(value, list) else decode(value)):
                def calls(api, row=row, as_list=as_list):
                    self.assertIsNotNone(getattr(api, row["call"])(*map(as_list, row["send"])))
                    return bytes(8 if row["game"] == READER else 16)

                with self.subTest(row["call"], send=str(row["send"])):
                    if row["says"] is None:
                        self.assertFalse(play(calls, row["game"]).won)
                    else:
                        with self.assertRaises((TypeError, ValueError)) as caught:
                            play(calls, row["game"])
                        self.assertIn(row["says"], str(caught.exception))

    def test_unusual_answers_are_decided_by_the_table_of_the_page(self):
        for row in TABLE["answers"]:
            with self.subTest(row["game"], answer=str(row["answer"])):
                if row["says"] is None:
                    self.assertFalse(play(lambda _: decode(row["answer"]), row["game"]).won)
                else:
                    with self.assertRaises((TypeError, ValueError)) as caught:
                        play(lambda _: decode(row["answer"]), row["game"])
                    self.assertIn(row["says"], str(caught.exception))

    def test_a_program_gets_these_calls_and_cannot_hide_a_broken_rule(self):
        def looks_inside(api):
            self.assertEqual([name for name in dir(api) if not name.startswith("_")], ["ask_tag", "false_tag", "tamper"])
            self.assertFalse(any(hasattr(api, name) for name in ("finish", "_x", "_y")))
            return bytearray(X_BYTES + Y_BYTES)

        def hides_an_error(api):
            with contextlib.suppress(ValueError):
                api.ask_tag(ZERO, 0)
            return X_BYTES

        self.assertTrue(play(looks_inside, MIDDLE, oracle.HBPlusGame(X, Y)).won)
        with self.assertRaisesRegex(ValueError, "from 1 to 1,000"):
            play(hides_an_error, READER, oracle.HBGame(X))

    def test_the_limits_end_a_game_and_not_one_step_earlier(self):
        for game in (oracle.HBGame(), oracle.HBPlusGame()):
            for _ in range(6):
                game.ask_tag(ZERO, 1000)
            game.ask_tag(ZERO, 500)
            with self.assertRaisesRegex(RuntimeError, "allows 6,500 tag replies. This call would bring your total to 6,501"):
                game.ask_tag(ZERO, 1)

        for last in (lambda game: game.tamper(ZERO, 1), lambda game: game.false_tag(ZERO, ZERO)):
            game = oracle.HBPlusGame()
            game._sessions = oracle.SESSION_LIMIT - 1
            last(game)
            with self.assertRaisesRegex(RuntimeError, "allows 1,400 sessions. This call would bring your total to 1,401"):
                last(game)

        for name in ("ask_tag", "tamper", "false_tag"):
            game = oracle.HBPlusGame()
            game._calls = oracle.CALL_LIMIT - 1
            arguments = (ZERO, ZERO) if name == "false_tag" else (ZERO, 1)
            getattr(game, name)(*arguments)
            with self.assertRaisesRegex(RuntimeError, f"allows 1000 oracle calls.*number 1001 .oracle.{name}"):
                getattr(game, name)(*arguments)


class ProgramTests(unittest.TestCase):
    def test_the_solutions_win_and_the_controls_do_not(self):
        for exercise, name, old, new in (
            (READER, "solutions/malicious_reader.py", "REPEATS = 101", "REPEATS = 1"),
            (MIDDLE, "solutions/man_in_the_middle.py", "PATIENCE = 20", "PATIENCE = 1"),
        ):
            for _ in range(2):
                self.assertTrue(play(program(name), exercise).won)
                result = play(program(name, old, new), exercise)
                self.assertEqual((result.won, result.title), (False, "x is not right"))

    def test_the_first_attack_learns_nothing_from_an_hb_plus_tag(self):
        attack = program("solutions/malicious_reader.py")
        result = play(lambda api: attack(api) + bytes(8), MIDDLE)
        self.assertEqual((result.won, result.title), (False, "x is not right"))

    def test_the_command_line_counts_the_wins(self):
        for name, line in (
            ("solutions/malicious_reader.py", "malicious-reader: 2/2 wins"),
            ("starters/malicious_reader.py", "malicious-reader: 0/2 wins"),
            ("starters/man_in_the_middle.py", "man-in-the-middle: 0/2 wins"),
        ):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / name), "--trials", "2"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
