# Noisy Parity Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-noisy-parity/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/malicious_reader.py` and read it.
2. Run it. It returns a key of zeros, so it wins no games yet.

   ```sh
   python3 run_game.py starters/malicious_reader.py
   ```

3. Change the program until it wins.
4. Then do the same with `starters/man_in_the_middle.py`.

On Windows, type `py` instead of `python3`.

## The two exercises

| Exercise | The tag | Your position | Your program returns |
| --- | --- | --- | --- |
| `malicious-reader` | HB | you play the reader and choose the challenges | the secret x, 8 bytes |
| `man-in-the-middle` | HB+ | you change messages between the tag and its honest reader | the secret x and then the secret y, 16 bytes together |

Every game makes a new tag with new secrets of 64 random bits each. You win when every bit is right.
All vectors here have 64 bits and are written as 8 bytes. The first bit is the highest bit of the
first byte.

The sign `·` in a·x stands for the parity of two vectors: 1 when an odd number of positions hold a 1
in both of them, and 0 otherwise. The sign `⊕` is XOR.

- An HB tag gets a challenge a and replies z = a·x ⊕ noise. The noise is 1 with probability 1/4, so
  about 1 reply in 4 is changed.
- An HB+ tag first sends a new random vector b. Then it gets a and replies z = a·x ⊕ b·y ⊕ noise.
- The honest reader knows x and y. It runs a session of 80 rounds and checks in every round that
  z = a·x ⊕ b·y. It accepts the tag when at most 20 checks fail. The noise alone breaks that limit in
  44% of the honest sessions.

## The oracle

| Call | Exercise | What it does |
| --- | --- | --- |
| `oracle.ask_tag(challenge, times)` | both | sends the same challenge `times` times and returns the list of replies, each 0 or 1. An HB+ tag also uses a new b for each reply, and you do not see it. |
| `oracle.tamper(delta, times)` | `man-in-the-middle` | runs `times` sessions between the tag and the honest reader. In every round, the tag gets a ⊕ delta instead of a. Returns a list: `True` when the reader accepted. |
| `oracle.false_tag(b, x)` | `man-in-the-middle` | runs one session in which you play the tag. You send the same b in every round and the reply a·x without noise, for the x that you give. Returns `True` when the reader accepted you. |

`times` is a whole number from 1 to 1,000. In one game you may make 1,000 calls, get 6,500 tag
replies, and run 1,400 sessions (`tamper` and `false_tag` together).

A call that breaks a rule ends the game as an error, as on the page, even when your program catches
the error.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: the programs for you to finish.
- `solutions/`: a worked answer for each exercise. Try it yourself first.
- `oracle.py`: the tags, the honest reader and the rules of the games.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

Your program attacks only the tags that `oracle.py` makes in memory. The kit never uses a network, a
radio or a real tag.
