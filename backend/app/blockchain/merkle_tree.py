import hashlib
from typing import List, Dict, Any


def _to_bytes(hex_or_str: str) -> bytes:
    cleaned = hex_or_str[2:] if hex_or_str.startswith("0x") else hex_or_str
    try:
        return bytes.fromhex(cleaned)
    except ValueError:
        return hex_or_str.encode("utf-8")


def hash_pair(left: str, right: str) -> str:
    """Computes SHA-256 over concatenated 32-byte left and right node hashes."""
    return hashlib.sha256(_to_bytes(left) + _to_bytes(right)).hexdigest()


def build_merkle_tree(leaves: List[str]) -> Dict[str, Any]:
    """
    Builds a deterministic binary SHA-256 Merkle Tree from leaf hex hashes.
    Odd layers duplicate the trailing node (Bitcoin/EVM-compatible Merkle padding).
    """
    if not leaves:
        empty_root = hashlib.sha256(b"").hexdigest()
        return {"root": empty_root, "levels": [[empty_root]]}

    current_level = [leaf.lower() for leaf in leaves]
    levels: List[List[str]] = [current_level]

    while len(current_level) > 1:
        if len(current_level) % 2 == 1:
            current_level = current_level + [current_level[-1]]
            levels[-1] = current_level

        next_level: List[str] = []
        for i in range(0, len(current_level), 2):
            next_level.append(hash_pair(current_level[i], current_level[i + 1]))

        levels.append(next_level)
        current_level = next_level

    return {"root": current_level[0], "levels": levels}


def generate_merkle_proof(leaves: List[str], target_index: int) -> List[Dict[str, str]]:
    """
    Generates an inclusion proof (sibling hashes & positions) for leaf at `target_index`.
    """
    if not leaves or target_index < 0 or target_index >= len(leaves):
        raise ValueError("Invalid target_index for Merkle proof generation")

    tree = build_merkle_tree(leaves)
    levels = tree["levels"]
    proof: List[Dict[str, str]] = []
    idx = target_index

    for level in levels[:-1]:
        is_right_node = idx % 2 == 1
        sibling_idx = idx - 1 if is_right_node else idx + 1
        sibling_hash = level[sibling_idx]
        proof.append({
            "position": "left" if is_right_node else "right",
            "hash": sibling_hash,
        })
        idx //= 2

    return proof


def verify_merkle_proof(
    leaf_hash: str,
    proof: List[Dict[str, str]],
    expected_root: str
) -> bool:
    """Verifies a leaf hash against an expected Merkle root using the sibling proof path."""
    current = leaf_hash.lower()
    for step in proof:
        sibling = step["hash"].lower()
        if step["position"] == "left":
            current = hash_pair(sibling, current)
        else:
            current = hash_pair(current, sibling)
    return current.lower() == expected_root.lower()
