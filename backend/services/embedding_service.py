import os
import requests
from dotenv import load_dotenv

load_dotenv()

URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent"
DIMENSIONS = 384  # matches the existing Supabase vector column


def get_embedding(text: str, is_query: bool = False) -> list:
    # gemini-embedding-2 takes the task as a text prefix, different for queries and stored text.
    prompt = f"task: search result | query: {text}" if is_query else f"title: none | text: {text}"
    response = requests.post(
        URL,
        headers={"x-goog-api-key": os.getenv("GEMINI_API_KEY", "")},
        json={"content": {"parts": [{"text": prompt}]}, "output_dimensionality": DIMENSIONS},
        timeout=15,
    )
    response.raise_for_status()
    return response.json()["embedding"]["values"]
