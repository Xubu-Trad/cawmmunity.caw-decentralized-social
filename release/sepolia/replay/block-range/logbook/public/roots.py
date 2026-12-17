"""Independent receipt trie roots for the JS boundary test. No network."""
import json
from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint


def roots():
    t = Trie(secured=False, default=None)
    answers = {}
    for i in range(512):
        value = rlp.encode((Uint(1), Uint(21000 * (i + 1)), bytes(256), ()))
        trie_set(t, rlp.encode(Uint(i)), value)
        if i + 1 in (127, 128, 129, 255, 256, 257, 258, 273, 512):
            answers[str(i + 1)] = "0x" + root(t).hex()
    return answers


if __name__ == "__main__":
    print(json.dumps(roots(), indent=2))
