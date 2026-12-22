def to_bytes(bits: list) -> bytes:
    """Write 64 bits as 8 bytes. bits[0] is the first bit, the one on the left."""
    return int("".join(str(bit) for bit in bits), 2).to_bytes(8, "big")


def recover(oracle) -> bytes:
    # delta = 0 changes nothing, so these are 12 honest sessions between tag and reader.
    accepted = oracle.tamper(bytes(8), 12)
    print("honest sessions accepted:", accepted)

    # TODO, first secret: find x with oracle.tamper(delta, times).
    # What does one accepted session tell you? What does one rejected session tell you?
    x = [0] * 64

    # TODO, second secret: find y with oracle.false_tag(b, x).
    # It returns True when the reader accepts you as the tag. You need the right x for it.
    y = [0] * 64

    return to_bytes(x) + to_bytes(y)
