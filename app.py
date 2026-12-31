"""FastAPI backend serving the CineExtract UI and movie extraction API."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from core import (
    Movie,
    extract_movie_info,
    get_model_name,
    is_api_key_configured,
)

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("cineextract")

app = FastAPI(
    title="CineExtract API",
    description="Extract structured movie metadata from unstructured reviews and paragraphs using LangChain & Groq.",
    version="1.0.0",
)


class ExtractRequest(BaseModel):
    """Request payload for the movie extraction endpoint."""

    paragraph: str = Field(
        ...,
        min_length=10,
        max_length=5000,
        description="A movie review or paragraph containing movie details.",
        examples=[
            "Christopher Nolan's Inception (2010) is a mind-bending sci-fi thriller starring Leonardo DiCaprio and Joseph Gordon-Levitt. I'd rate it 9.2/10."
        ],
    )


class ExtractResponse(BaseModel):
    """Response payload containing extracted movie details and model info."""

    movie: Movie
    model: str


class HealthResponse(BaseModel):
    """Service health metadata."""

    status: str
    model: str
    api_key_configured: bool
    message: Optional[str] = None


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Return API status and whether the Groq API key is configured."""
    configured = is_api_key_configured()
    return HealthResponse(
        status="ok",
        model=get_model_name(),
        api_key_configured=configured,
        message=None
        if configured
        else "GROQ_API_KEY is missing. Add it to your .env file to enable extraction.",
    )


@app.post("/api/extract", response_model=ExtractResponse, tags=["Extraction"])
def extract_movie(payload: ExtractRequest) -> ExtractResponse:
    """Extract structured movie metadata from the supplied paragraph."""
    try:
        movie = extract_movie_info(payload.paragraph)
        return ExtractResponse(movie=movie, model=get_model_name())
    except RuntimeError as exc:
        logger.warning("Configuration error during extraction: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Failed to extract movie information")
        raise HTTPException(
            status_code=502,
            detail=f"Failed to extract structured movie data from the model: {exc}",
        ) from exc


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    """Serve the frontend single-page application."""
    return FileResponse(str(STATIC_DIR / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
