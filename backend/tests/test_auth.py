"""The token check (SI1, SI6, concern 26): Supabase's tokens in the built app, the stand-in's in
local mode. The built app's tokens are signed with keys made for the test, and the network is
faked where Supabase's keys list would come from, so nothing reaches Supabase."""

import io
import json
import time
import urllib.request
from typing import Any
from urllib.error import URLError

import jwt
import pytest
from accountable import auth
from accountable.app import create_app
from accountable.db import people, transaction
from conftest import ROBIN, SAM, TESS, bearer
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm, RSAAlgorithm
from sqlalchemy import select

SUPABASE_URL = "https://project.supabase.example"
ISSUER = f"{SUPABASE_URL}/auth/v1"
USER_ID = "6f1c2d3e-0000-4000-8000-00000000abcd"
SIGNED_OUT = {"detail": "Sign in to continue"}


class SigningKey:
    """A key pair like one of Supabase's, made for the test."""

    def __init__(self, kid: str, algorithm: str = "ES256"):
        self.kid = kid
        self.algorithm = algorithm
        if algorithm == "ES256":
            self.private = ec.generate_private_key(ec.SECP256R1())
            self.public = ECAlgorithm.to_jwk(self.private.public_key(), as_dict=True)
        else:
            self.private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            self.public = RSAAlgorithm.to_jwk(self.private.public_key(), as_dict=True)
        self.public |= {"kid": kid, "alg": algorithm, "use": "sig"}

    def sign(self, **changes: Any) -> str:
        claims = {
            "sub": USER_ID,
            "email": "maya@team.example",
            "user_metadata": {"display_name": "Maya Chen"},
            "aud": "authenticated",
            "iss": ISSUER,
            "exp": int(time.time()) + 3600,
            "role": "authenticated",
        } | changes
        claims = {k: v for k, v in claims.items() if v is not None}
        return jwt.encode(claims, self.private, algorithm=self.algorithm, headers={"kid": self.kid})


@pytest.fixture(scope="module")
def key() -> SigningKey:
    return SigningKey("key-1")


@pytest.fixture(scope="module")
def rsa_key() -> SigningKey:
    return SigningKey("key-rsa", "RS256")


class Published(list):
    """Supabase's public keys, as its keys address lists them, counting each fetch."""

    fetches = 0


@pytest.fixture
def published(monkeypatch: pytest.MonkeyPatch, key: SigningKey) -> Published:
    """Only the network is faked, so PyJWT's own client keeps and fetches the keys as it would."""
    keys = Published([key.public])

    def answer(_opener, request: urllib.request.Request, **_: Any) -> io.BytesIO:
        assert request.full_url == f"{ISSUER}/.well-known/jwks.json"
        keys.fetches += 1
        return io.BytesIO(json.dumps({"keys": list(keys)}).encode())

    monkeypatch.setattr(urllib.request.OpenerDirector, "open", answer)
    return keys


@pytest.fixture
def built(monkeypatch: pytest.MonkeyPatch, engine, db_file, published):
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:password@pooler.example:5432/postgres")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example")
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        yield client


def me(client: TestClient, token: str | None):
    headers = {} if token is None else {"Authorization": f"Bearer {token}"}
    return client.get("/api/me", headers=headers)


def stored(engine) -> list[dict[str, Any]]:
    with transaction(engine, write=False) as c:
        return [dict(r) for r in c.execute(select(people.c.id, people.c.display_name, people.c.email)).mappings()]


# ------------------------------------------------------------------ the built app


def test_a_good_token_signs_in_with_its_id_email_and_name(built, key, engine):
    reply = me(built, key.sign())
    assert reply.status_code == 200
    assert reply.json() == {"name": "Maya Chen", "email": "maya@team.example"}
    assert stored(engine) == [{"id": USER_ID, "display_name": "Maya Chen", "email": "maya@team.example"}]


def test_an_rs256_token_signs_in_too(built, rsa_key, published):
    published.append(rsa_key.public)
    assert me(built, rsa_key.sign()).status_code == 200


@pytest.mark.parametrize(
    "changes",
    [
        {"exp": int(time.time()) - 60},
        {"aud": "anon"},
        {"iss": "https://another.supabase.example/auth/v1"},
        {"sub": None},
        {"exp": None},
    ],
    ids=["expired", "another audience", "another issuer", "no subject", "no expiry"],
)
def test_a_token_that_fails_a_check_is_refused(built, key, changes):
    reply = me(built, key.sign(**changes))
    assert reply.status_code == 401
    assert reply.json() == SIGNED_OUT


def test_a_token_signed_with_another_key_is_refused(built):
    impostor = SigningKey("key-1")
    assert me(built, impostor.sign()).json() == SIGNED_OUT


def test_a_token_signed_with_a_shared_secret_is_refused(built):
    token = jwt.encode(
        {"sub": USER_ID, "aud": "authenticated", "iss": ISSUER, "exp": int(time.time()) + 60},
        "a-shared-secret-long-enough-for-hs256",
        algorithm="HS256",
        headers={"kid": "key-1"},
    )
    assert me(built, token).json() == SIGNED_OUT


@pytest.mark.parametrize("header", ["", "Bearer", "Bearer ", "Basic abc", "Bearer not.a.token", "bearer x y"])
def test_a_missing_or_malformed_token_is_refused(built, header):
    reply = built.get("/api/me", headers={"Authorization": header} if header else {})
    assert reply.status_code == 401
    assert reply.json() == SIGNED_OUT


def test_the_stand_ins_token_is_refused_outside_local_mode(built):
    reply = built.get("/api/me", headers=bearer(ROBIN))
    assert reply.status_code == 401


def test_a_token_from_a_clock_a_little_ahead_still_signs_in(built, key):
    # Supabase's clock and this computer's are never quite the same: a token issued a few seconds
    # "in the future" is still good, or every sign-in on a slow clock would end at once.
    reply = me(built, key.sign(iat=int(time.time()) + 5))
    assert reply.status_code == 200


def test_keys_out_of_reach_are_a_503_not_a_sign_out(built, key, monkeypatch: pytest.MonkeyPatch):
    def unreachable(_opener, _request, **_: Any) -> io.BytesIO:
        raise URLError("timed out")

    monkeypatch.setattr(urllib.request.OpenerDirector, "open", unreachable)
    reply = me(built, key.sign())
    assert reply.status_code == 503
    assert reply.json() == {"detail": "Accountable can't reach its sign-in service. Try again in a minute."}


def test_a_token_naming_a_new_key_fetches_the_keys_again(built, key, published, monkeypatch: pytest.MonkeyPatch):
    # As if the wait between fetches were over by the time the new key is used.
    monkeypatch.setattr(auth, "KEYS_COOLDOWN", 0)
    assert me(built, key.sign()).status_code == 200
    assert me(built, key.sign()).status_code == 200
    assert published.fetches == 1

    rotated = SigningKey("key-2")
    published.append(rotated.public)
    assert me(built, rotated.sign()).status_code == 200
    assert published.fetches == 2


def test_tokens_naming_made_up_keys_fetch_the_keys_no_more_than_once_in_the_wait(built, key, published):
    # Anyone can send a token naming a key that isn't there. Each mustn't make the backend ask
    # Supabase for its keys again, or a stream of them would.
    assert me(built, key.sign()).status_code == 200
    for kid in ("made-up-1", "made-up-2", "made-up-3"):
        assert me(built, SigningKey(kid).sign()).json() == SIGNED_OUT
    assert published.fetches == 1


def test_a_key_supabase_revokes_stops_signing_in_once_the_keys_are_fetched_again(
    built, key, published, monkeypatch: pytest.MonkeyPatch
):
    # The keys are kept for KEYS_LIFESPAN, made short here so the test needn't wait 5 minutes.
    monkeypatch.setattr(auth, "KEYS_LIFESPAN", 0.05)
    assert me(built, key.sign()).status_code == 200

    published.remove(key.public)
    published.append(SigningKey("key-2").public)
    time.sleep(0.1)
    assert me(built, key.sign()).json() == SIGNED_OUT
    assert published.fetches == 2


def test_a_name_with_spaces_only_counts_as_none(built, key):
    reply = me(built, key.sign(user_metadata={"display_name": "   "}))
    assert reply.json() == {"name": "maya@team.example", "email": "maya@team.example"}


# ------------------------------------------------------------------ local mode


@pytest.mark.parametrize(
    "email, name",
    [(ROBIN, "Robin Voss"), (TESS, "Tess Marsh"), (SAM, SAM), ("Robin@Example.com", "Robin Voss")],
)
def test_the_stand_in_signs_in_with_any_email(client, engine, email, name):
    reply = client.get("/api/me", headers=bearer(email))
    assert reply.json() == {"name": name, "email": email}
    assert {"id": f"local:{email}", "display_name": None if name == email else name, "email": email} in stored(engine)


@pytest.mark.parametrize("token", ["local:", "local:   ", "local:no-at-sign", "robin@example.com"])
def test_local_mode_refuses_a_token_that_isnt_a_stand_ins(client, token):
    reply = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert reply.status_code == 401
    assert reply.json() == SIGNED_OUT


def test_local_mode_refuses_supabases_tokens(client, key):
    assert client.get("/api/me", headers={"Authorization": f"Bearer {key.sign()}"}).status_code == 401
