"""Shared fixtures and mock helpers for direct-mode escrow tests."""

import json
import os

# --- Windows harness shim ---------------------------------------------------
# gltest's direct loader writes the encoded message to a temp file, dup2()s it
# onto stdin, then immediately os.unlink()s the path. On Windows you cannot
# unlink a file that is still open (it remains dup'd onto fd 0 for the contract
# to read), so the cleanup raises PermissionError [WinError 32]. This is a bug
# in the third-party loader, not in the contract. We tolerate that one specific
# failure here; the OS reclaims the temp file on its normal sweep.
if os.name == "nt":
    _real_unlink = os.unlink

    def _tolerant_unlink(path, *args, **kwargs):
        try:
            return _real_unlink(path, *args, **kwargs)
        except PermissionError:
            return None

    os.unlink = _tolerant_unlink

CONTRACT = "contracts/escrow.py"

ONE_TOKEN = 10**18  # atto-scale unit used across the tests


def addr_hex(addr) -> str:
    """Normalize a direct-mode test address (bytes or Address) to a 0x hex string."""
    if hasattr(addr, "as_hex"):
        return addr.as_hex
    if isinstance(addr, (bytes, bytearray)):
        return "0x" + bytes(addr).hex()
    return str(addr)


def same_addr(a: str, b: str) -> bool:
    """Compare two hex addresses ignoring checksum casing."""
    return a.lower() == b.lower()


def mock_deliverable(direct_vm, text: str = "A complete logo in PNG format."):
    """Mock the web.render() fetch of the freelancer's deliverable URL."""
    direct_vm.mock_web(r".*", {"status": 200, "body": text})


def mock_verdict(direct_vm, approved: bool, reasoning: str = "ok"):
    """Mock the LLM adjudication verdict."""
    direct_vm.mock_llm(
        r".*impartial reviewer.*",
        json.dumps({"approved": approved, "reasoning": reasoning}),
    )
