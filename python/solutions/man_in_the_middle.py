PATIENCE = 20  # sessions for each bit of x


def to_bytes(bits: list) -> bytes:
    """Write 64 bits as 8 bytes. bits[0] is the first bit, the one on the left."""
    return int("".join(str(bit) for bit in bits), 2).to_bytes(8, "big")


def one_at(i: int) -> bytes:
    """8 bytes with a single 1, at position i."""
    return to_bytes([1 if position == i else 0 for position in range(64)])


def recover(oracle) -> bytes:
    # Step 1, the man in the middle: change bit i of every challenge on its way to the tag.
    x = []
    for i in range(64):
        accepted = oracle.tamper(one_at(i), PATIENCE)

        # If bit i of x is 1, the change turns every reply around. Then the reader accepts only
        # about 1 session in 10^20. If bit i of x is 0, the change does nothing, and the reader
        # accepts 56% of the sessions. So one accepted session is enough to know that the bit is 0.
        # One rejected session is not enough for a 1, because the noise alone can cause it.
        # Only 20 rejected sessions in a row mean 1. That is wrong for about 7 in 100 million zeros.
        x.append(0 if any(accepted) else 1)
    key_x = to_bytes(x)

    # Step 2, the false tag: the replies are a·x without noise. If bit i of y is 0, every check
    # of the reader passes. If it is 1, every check fails. One session shows one bit of y.
    y = []
    for i in range(64):
        y.append(0 if oracle.false_tag(one_at(i), key_x) else 1)

    return key_x + to_bytes(y)
