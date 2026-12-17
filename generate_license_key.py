import sys

# Must match SECRET_SALT in src/utils/license.js exactly
SECRET_SALT = "MULHAT-2ND-ED-2026-ALMAHMUDIYYA"


def fnv1a32(s: str) -> int:
    h = 0x811C9DC5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def make_key(device_id: str) -> str:
    clean_id = device_id.strip().upper()
    h1 = f"{fnv1a32(f'{SECRET_SALT}:{clean_id}:1'):08X}"
    h2 = f"{fnv1a32(f'{SECRET_SALT}:{clean_id}:2'):08X}"
    return f"{h1[:4]}-{h1[4:8]}-{h2[:4]}"


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python generate_license_key.py MLH-XXXXXX")
        sys.exit(1)
    did = sys.argv[1].strip().upper()
    print(f"Device ID      : {did}")
    print(f"Activation Key : {make_key(did)}")