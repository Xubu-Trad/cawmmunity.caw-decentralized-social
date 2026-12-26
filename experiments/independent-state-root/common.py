"""Bounded encoding and file format helpers."""
import hashlib
import json
import re

from eth_hash.backends.pycryptodome import keccak256 as keccak
import rlp

EMPTY_TRIE = keccak(rlp.encode(b""))
EMPTY_CODE = keccak(b"")
EMPTY_OMMERS = keccak(rlp.encode([]))
MAX_JSON = 131_072


class Rejected(ValueError):
    """An unsupported or inconsistent verification input."""


def require(condition, reason):
    if not condition:
        raise Rejected(reason)


def fields(value, expected, reason):
    require(type(value) is dict and set(value) == set(expected.split()), reason)


def raw(value, size=None, maximum=1024):
    require(type(value) is str and len(value) <= 2 + 2 * maximum and
            re.fullmatch(r"0x(?:[0-9a-f]{2})*", value), "BYTES_ENCODING")
    data = bytes.fromhex(value[2:])
    require(size is None or len(data) == size, "BYTES_LENGTH")
    return data


def hx(value):
    return "0x" + value.hex()


def digest(value):
    return hashlib.sha256(value).hexdigest()


def digest_text(value):
    require(type(value) is str and re.fullmatch("[0-9a-f]{64}", value), "SHA256_ENCODING")
    return value


def quantity(value, bits=256):
    require(type(value) is str and len(value) <= 2 + (bits + 3) // 4 and
            re.fullmatch(r"0x(?:0|[1-9a-f][0-9a-f]*)", value), "QUANTITY_ENCODING")
    return uint(int(value, 16), bits)


def uint(value, bits=256):
    require(type(value) is int and 0 <= value < 1 << bits, "INTEGER_BOUNDS")
    return value


def number(value, bits=256):
    require(type(value) is bytes and value[:1] != b"\0" and
            len(value) <= (bits + 7) // 8, "NONCANONICAL_INTEGER")
    return uint(int.from_bytes(value, "big"), bits)


def decode_rlp(value):
    try:
        return rlp.decode(value, strict=True)
    except rlp.DecodingError as exc:
        raise Rejected("NONCANONICAL_RLP") from exc


def bounded_read(path):
    with path.open("rb") as handle:
        data = handle.read(MAX_JSON + 1)
    require(len(data) <= MAX_JSON, "INPUT_SIZE_LIMIT")
    return data


def load(data):
    require(len(data) <= MAX_JSON, "INPUT_SIZE_LIMIT")

    def no_duplicate(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, "DUPLICATE_JSON_KEY")
            result[key] = value
        return result

    def signed_int(value):
        require(len(value) <= 80 and value != "-0", "JSON_INTEGER_ENCODING")
        return int(value)

    def invalid_number(_value):
        raise Rejected("JSON_NUMBER_ENCODING")

    try:
        return json.loads(data.decode("utf-8"), object_pairs_hook=no_duplicate,
                          parse_int=signed_int, parse_constant=invalid_number, parse_float=invalid_number)
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError) as exc:
        raise Rejected("MALFORMED_JSON") from exc


def encoded(value):
    return (json.dumps(value, sort_keys=True, indent=2, ensure_ascii=True, allow_nan=False) + "\n").encode()


def write_new(path, value):
    with path.open("xb") as handle:
        handle.write(value)
