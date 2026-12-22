REPEATS = 101  # an odd number, so that a vote never ends in a tie


def to_bytes(bits: list) -> bytes:
    """Write 64 bits as 8 bytes. bits[0] is the first bit, the one on the left."""
    return int("".join(str(bit) for bit in bits), 2).to_bytes(8, "big")


def recover(oracle) -> bytes:
    x = []
    for i in range(64):
        # This challenge has a single 1, at position i. Then a·x is exactly bit i of x.
        challenge = [0] * 64
        challenge[i] = 1

        # The noise changes about 1 reply in 4, so about 3 of 4 replies show the true bit.
        # Repeat the same challenge and take the value that comes more often.
        replies = oracle.ask_tag(to_bytes(challenge), REPEATS)
        x.append(1 if sum(replies) > REPEATS / 2 else 0)

    # One vote is wrong only when more than half of its replies are changed.
    # With 101 replies this happens about 3 times in 100 million votes.
    return to_bytes(x)
