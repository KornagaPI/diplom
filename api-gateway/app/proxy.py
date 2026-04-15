from __future__ import annotations

from collections.abc import Mapping

import httpx
from fastapi import HTTPException, Request, Response

_client: httpx.AsyncClient | None = None


def get_http_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=30.0)
    return _client


async def close_http_client() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def proxy_request(
    request: Request,
    service_url: str,
    path: str,
    *,
    allowed_headers: set[str] | None = None,
) -> Response:
    body = await request.body()
    headers = {}
    allowed_headers = allowed_headers or {"authorization", "content-type", "x-internal-key"}
    for key, value in request.headers.items():
        if key.lower() in allowed_headers:
            headers[key] = value

    client = get_http_client()
    try:
        upstream = await client.request(
            method=request.method,
            url=f"{service_url}{path}",
            content=body or None,
            headers=headers,
            params=request.query_params,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream service unavailable: {exc}") from exc

    response_headers: Mapping[str, str] = {
        key: value
        for key, value in upstream.headers.items()
        if key.lower() in {"content-type"}
    }
    return Response(content=upstream.content, status_code=upstream.status_code, headers=dict(response_headers))
