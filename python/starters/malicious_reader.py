def to_bytes(bits: list) -> bytes:
    """Write 64 bits as 8 bytes. bits[0] is the first bit, the one on the left."""
    return int("".join(str(bit) for bit in bits), 2).to_bytes(8, "big")


def recover(oracle) -> bytes:
    # Send one challenge a to the tag and ask for 12 replies z = a·x ⊕ noise.
    challenge = to_bytes([1, 1, 0, 0] * 16)
    replies = oracle.ask_tag(challenge, 12)
    print("challenge:", challenge.hex())
    print("replies:  ", replies)

    # TODO: find all 64 bits of x.
    # Decide which challenges you send and how often you send each one.
    # You may ask for 6,500 replies in one game.
    x = [0] * 64
    return to_bytes(x)
