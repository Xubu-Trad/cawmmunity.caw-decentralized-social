"""Compare an existing Linux amd64 Anvil executable with its public bundle.

Never executes or installs the file. The reviewer chooses their GitHub CLI
and trust roots. GitHub CLI may refresh its public trust metadata.
"""
from hashlib import sha256
from pathlib import Path
import json
import subprocess
import sys

SOURCE = "b0a9dd9ceda36f63e2326ce530c10e6916f4b8a2"
REPO = "foundry-rs/foundry"
PROFILES = {
    "1eaa28361b8ef92f80a0eaf4f1d90e42744e07e79a3bee5e5de95e178c8aeedf":
        ("stable", "stable", "20430791965", "49f685ffa1dc4f777504dbcd6d003b87b3690056079c96c92d561e8f66c2fede"),
    "b47362d2159aa0f2f575320e5e529bb5a91093cb62dc6bd30c0022018aa9f738":
        ("versioned", "v1.5.1", "20372391234", "89e2303269282692145a2020a6c4f87d12ccf13edec6ebd36a8b9a5b3ea3fc97")
}


def require(condition, message):
    if not condition:
        raise SystemExit("INCOMPLETE. " + message)


def read_binary(binary):
    require(binary.is_file() and binary.stat().st_size == 34276528, "Expected a known Linux x86_64 release.")
    digest = sha256(binary.read_bytes()).hexdigest()
    require(digest in PROFILES, "Different build. Do not substitute a digest.")
    return digest


def verify(binary):
    digest = read_binary(binary)
    label, tag, run, expected = PROFILES[digest]
    bundle = Path(__file__).with_name(label + ".jsonl")
    require(sha256(bundle.read_bytes()).hexdigest() == expected, "Bundle bytes differ.")
    ref = "refs/tags/" + tag
    workflow = "https://github.com/" + REPO + "/.github/workflows/release.yml@" + ref
    cmd = ["gh", "attestation", "verify", str(binary), "--repo", REPO,
           "--bundle", str(bundle), "--source-digest", SOURCE, "--format", "json"]
    response = subprocess.run(cmd + ["--source-ref", ref, "--cert-identity", workflow],
                              capture_output=True, timeout=90)
    require(response.returncode == 0, "GitHub CLI verification failed. Check trust material, connectivity and file identity.")
    results = json.loads(response.stdout)
    require(len(results) == 1, "Unexpected evidence count.")
    proof = results[0]["verificationResult"]
    cert = proof["signature"]["certificate"]
    identity = {
        "issuer": "https://token.actions.githubusercontent.com",
        "subjectAlternativeName": workflow,
        "sourceRepositoryDigest": SOURCE,
        "sourceRepositoryRef": ref,
        "sourceRepositoryIdentifier": "404320053",
        "sourceRepositoryOwnerIdentifier": "99892494",
        "sourceRepositoryURI": "https://github.com/" + REPO,
        "runInvocationURI": "https://github.com/" + REPO + "/actions/runs/" + run + "/attempts/1",
        "runnerEnvironment": "self-hosted"
    }
    for key, value in identity.items():
        require(cert.get(key) == value, "Identity mismatch on " + key)
    require(any(x["type"] == "Tlog" and x["uri"] == "https://rekor.sigstore.dev"
                for x in proof["verifiedTimestamps"]), "Missing transparency record.")
    subject = [x["digest"]["sha256"] for x in proof["statement"]["subject"] if x["name"] == "anvil"]
    require(subject == [digest], "Subject mismatch.")
    other = "refs/tags/" + ("stable" if label == "versioned" else "v1.5.1")
    denial = subprocess.run(cmd + ["--source-ref", other], capture_output=True, timeout=90)
    require(denial.returncode != 0 and
            ("expected SourceRepositoryRef to be " + other + ", got " + ref).encode() in denial.stderr,
            "Expected an explicit other-tag refusal. A CLI failure is inconclusive.")
    require(read_binary(binary) == digest, "Artifact changed.")
    return dict(result="PASS_WITHIN_SCOPE", source=SOURCE, tag=ref, sha256=digest, run=run,
                runner="self-hosted", reproducibleBinary="NOT_RUN", otherTag="REFUSED")


if __name__ == "__main__":
    require(len(sys.argv) == 2, "Give the path of one Anvil file.")
    print(json.dumps(verify(Path(sys.argv[1]).resolve()), indent=2))
