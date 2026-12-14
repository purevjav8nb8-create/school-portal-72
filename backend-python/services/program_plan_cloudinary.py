from urllib.parse import urljoin, urlparse, urlunparse

import httpx
from fastapi import HTTPException

_CLOUDINARY_HOST = "res.cloudinary.com"
_MAX_ASSET_BYTES = 20 * 1024 * 1024


def _download_cloudinary_asset(url: str, expected_kind: str) -> bytes:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != _CLOUDINARY_HOST or not parsed.path.startswith("/"):
        raise HTTPException(status_code=422, detail="Зөвхөн Cloudinary-д байршуулсан PDF, XLSX болон зураг ашиглана уу.")
    if expected_kind == "image" and "/image/upload/" not in parsed.path:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамга зураг хэлбэртэй байх шаардлагатай.")
    if expected_kind == "pdf" and "/image/upload/" not in parsed.path:
        raise HTTPException(status_code=422, detail="Хөтөлбөрийн эх файл Cloudinary PDF байх шаардлагатай.")
    if expected_kind in {"xlsx", "docx"} and "/raw/upload/" not in parsed.path:
        raise HTTPException(status_code=422, detail="Office файл Cloudinary raw файл байх шаардлагатай.")
    if expected_kind == "image":
        parsed = parsed._replace(path=parsed.path.replace("/image/upload/", "/image/upload/f_png/", 1))
        url = urlunparse(parsed)
    try:
        chunks = []
        size = 0
        with httpx.Client(timeout=20, follow_redirects=False) as client:
            for _ in range(6):
                with client.stream("GET", url) as response:
                    if response.is_redirect:
                        location = response.headers.get("location")
                        if not location:
                            raise HTTPException(status_code=422, detail="Cloudinary файл татах үед буруу redirect хариу ирлээ.")
                        redirected_url = urljoin(url, location)
                        redirected = urlparse(redirected_url)
                        if redirected.scheme != "https" or redirected.hostname != _CLOUDINARY_HOST:
                            raise HTTPException(status_code=422, detail="Cloudinary файл Cloudinary бус хаяг руу шилжсэн тул татаж чадсангүй.")
                        url = redirected_url
                        continue

                    response.raise_for_status()
                    content_length = response.headers.get("content-length")
                    if content_length and int(content_length) > _MAX_ASSET_BYTES:
                        raise HTTPException(status_code=413, detail="PDF, XLSX болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
                    for chunk in response.iter_bytes():
                        size += len(chunk)
                        if size > _MAX_ASSET_BYTES:
                            raise HTTPException(status_code=413, detail="PDF, XLSX болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
                        chunks.append(chunk)
                    break
            else:
                raise HTTPException(status_code=422, detail="Cloudinary файл хэт олон redirect хийсэн тул татаж чадсангүй.")
    except httpx.HTTPStatusError as error:
        raise HTTPException(status_code=422, detail=f"Cloudinary файл татахад HTTP {error.response.status_code} алдаа гарлаа.") from error
    except httpx.HTTPError as error:
        raise HTTPException(status_code=422, detail="PDF эсвэл зураг татаж чадсангүй.") from error
    content = b"".join(chunks)
    if not content:
        raise HTTPException(status_code=413, detail="PDF, XLSX болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
    return content
