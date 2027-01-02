"""Run once from backend/: python reembed.py. Safe to run again if it stops."""
import time
from services.embedding_service import get_embedding
from services.memory_service import supabase

rows, start = [], 0
while True:
    page = supabase.table("memories").select("id, content").order("id").range(start, start + 999).execute().data
    rows += page
    if len(page) < 1000:
        break
    start += 1000

for number, row in enumerate(rows, 1):
    supabase.table("memories").update({"embedding": get_embedding(row["content"])}).eq("id", row["id"]).execute()
    print(f"{number}/{len(rows)}")
    time.sleep(1)  # stay under the free-tier rate limit
