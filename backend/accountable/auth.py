"""Who is signed in: the token check, the stand-in sign-in and the people table's writes.

Every router but health and config checks the token (SI1). The person only ever comes from the
token, never from the request's body (PE2).

- The built app takes Supabase's access token, a JWT. Its signature must check against the
  project's public signing keys, which Supabase lists at its keys address. They're kept for 5
  minutes, so a key Supabase revokes stops working within that time. They're fetched again
  sooner when a token names a key that isn't there, but no more than once in 30 seconds, so
  tokens naming made-up keys can't make it ask Supabase on every request. Its expiry, audience and
  issuer are checked too, allowing 30 seconds either way between Supabase's clock and this one.
  If the keys can't be fetched, the request is a 503, not a sign-out (concern 20).
- Local mode takes the stand-in's token, `local:` and an email, and checks no password (SI6). It
  works only in local mode, which answers only this computer (concern 26).
"""

from dataclasses import dataclass
from typing import Any

import jwt
from fastapi import FastAPI, HTTPException, Request
from sqlalchemy import Connection, FromClause, Select, Table, func, insert, select, update
from sqlalchemy.sql.elements import ColumnElement

from . import clock
from .db import NAME_MAX, people

SIGN_IN = "Sign in to continue"
STAND_IN = "local:"

# The stand-in people with display names. Any other email signs in as a person without one (PE1).
STAND_INS = {"robin@example.com": "Robin Voss", "tess@example.com": "Tess Marsh"}

# Supabase signs with asymmetric keys. Its old shared secret would allow HS256, which is refused.
ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
# Seconds either way that Supabase's clock and this one may differ by.
CLOCK_LEEWAY = 30
KEYS_UNREACHABLE = "Accountable can't reach its sign-in service. Try again in a minute."
# Seconds to wait after fetching the keys before a token naming a key that isn't there can fetch
# them again. Anyone can send such a token, and each mustn't send a request to Supabase.
KEYS_COOLDOWN = 30
# Seconds the keys are kept before they're fetched again, so a key Supabase revokes stops
# signing anyone in within this time.
KEYS_LIFESPAN = 300


@dataclass(frozen=True)
class Person:
    id: str
    email: str
    display_name: str | None

    @property
    def name(self) -> str:
        """The display name, or the email without one (PE1)."""
        return self.display_name or self.email


def signed_out() -> HTTPException:
    return HTTPException(status_code=401, detail=SIGN_IN, headers={"WWW-Authenticate": "Bearer"})


def _clean(text: Any) -> str | None:
    if not isinstance(text, str) or not text.strip():
        return None
    return text.strip()[:NAME_MAX]


def bearer_token(request: Request) -> str:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip() or " " in token.strip():
        raise signed_out()
    return token.strip()


def stand_in(token: str) -> Person:
    """The stand-in person a `local:` token names. Its id is the token itself."""
    email = token.removeprefix(STAND_IN).strip() if token.startswith(STAND_IN) else ""
    if "@" not in email:
        raise signed_out()
    return Person(id=token, email=email, display_name=STAND_INS.get(email.lower()))


def signing_keys(app: FastAPI) -> jwt.PyJWKClient:
    """Supabase's public signing keys, kept in memory for `KEYS_LIFESPAN`, and fetched again
    sooner for a key they don't hold, once the wait since the last fetch is over.

    Only the whole list is kept. PyJWT can also keep each key it has used, but with no time
    limit, so a key Supabase has revoked would keep signing people in until a restart.
    """
    client = getattr(app.state, "signing_keys", None)
    if client is None:
        address = f"{app.state.settings.supabase_url}/auth/v1/.well-known/jwks.json"
        client = app.state.signing_keys = jwt.PyJWKClient(
            address, lifespan=KEYS_LIFESPAN, timeout=10, cooldown_duration=KEYS_COOLDOWN
        )
    return client


def supabase_person(app: FastAPI, token: str) -> Person:
    issuer = f"{app.state.settings.supabase_url}/auth/v1"
    try:
        key = signing_keys(app).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=ALGORITHMS,
            audience=AUDIENCE,
            issuer=issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
            # Supabase's clock and this one are never quite the same, so a token issued a few
            # seconds "in the future", or just past its expiry, still counts.
            leeway=CLOCK_LEEWAY,
        )
    except jwt.PyJWKClientConnectionError as error:
        # Supabase's keys out of reach for a moment isn't the person signing out (concern 20).
        raise HTTPException(status_code=503, detail=KEYS_UNREACHABLE) from error
    except jwt.PyJWTError as error:
        raise signed_out() from error
    metadata = claims.get("user_metadata")
    display_name = _clean(metadata.get("display_name")) if isinstance(metadata, dict) else None
    return Person(id=str(claims["sub"]), email=_clean(claims.get("email")) or "", display_name=display_name)


def current_person(request: Request) -> Person:
    """The signed-in person, from the request's token, or 401 {"detail": "Sign in to continue"}."""
    token = bearer_token(request)
    if request.app.state.local:
        return stand_in(token)
    if token.startswith(STAND_IN):
        raise signed_out()
    return supabase_person(request.app, token)


def remember(conn: Connection, person: Person) -> None:
    """Add the person to `people`, or bring their name and email up to date there (PE1)."""
    known = conn.execute(select(people.c.display_name, people.c.email).where(people.c.id == person.id)).first()
    if known is None:
        conn.execute(
            insert(people).values(
                id=person.id, display_name=person.display_name, email=person.email, updated_at=clock.now()
            )
        )
    elif (known.display_name, known.email) != (person.display_name, person.email):
        conn.execute(
            update(people)
            .where(people.c.id == person.id)
            .values(display_name=person.display_name, email=person.email, updated_at=clock.now())
        )


def name_of(person: FromClause) -> ColumnElement[str]:
    """A person's display name, or their email without one, for a query. Null for nobody."""
    return func.coalesce(person.c.display_name, person.c.email)


def with_who(query: Select, table: Table) -> Select:
    """A query of a record, with who added it and who last changed it by name, as `added_by` and
    `changed_by`: null for the sample data (PE3).

    They come in the record's own query, so a teammate's change or delete committed in between
    can't pair the record with someone else's name, or leave a record with no row for its names.
    """
    adder, changer = people.alias("adder"), people.alias("changer")
    return (
        query.add_columns(name_of(adder).label("added_by"), name_of(changer).label("changed_by"))
        .outerjoin(adder, table.c.created_by == adder.c.id)
        .outerjoin(changer, table.c.updated_by == changer.c.id)
    )


def who_of(row: Any) -> dict[str, str | None]:
    """The names `with_who` added to a row."""
    return {"added_by": row["added_by"], "changed_by": row["changed_by"]}
