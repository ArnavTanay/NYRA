from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel
from services.groq_services import get_response
from services.sentiment_service import classify_emotion
import asyncio

from services.embedding_service import get_embedding
from services.memory_service import save_memory, retrieve_memories, supabase

router = APIRouter()

class ChatMessage(BaseModel):
    role: str
    content: str

class ConversationRequest(BaseModel):
    messages: list[ChatMessage]

def get_user_id(authorization: str) -> str:
    token = authorization.removeprefix("Bearer ").strip()
    try:
        return supabase.auth.get_user(token).user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

@router.post("/chat")
async def chat(request: ConversationRequest, authorization: str = Header("")):
    user_id = await asyncio.to_thread(get_user_id, authorization)
    messages = [{"role": m.role, "content": m.content} for m in request.messages]
    last_message = messages[-1]["content"]
    emotion = classify_emotion(last_message)
    query_embedding = get_embedding(last_message)

    retrieved = await retrieve_memories(user_id, query_embedding)

    memory_text = "\n".join([f"Memory: {m['content']}" for m in retrieved])


    response = await asyncio.to_thread(get_response, messages, memory_text, emotion)
    chunk = f"User: {last_message} | NYRA: {response}"
    chunk_embed = get_embedding(chunk)
    await save_memory(user_id, chunk, chunk_embed)
    return {"response": response, "emotion": str(emotion), "memories": [m["content"] for m in retrieved]}



@router.get("/memories")
def list_memories(authorization: str = Header("")):
    user_id = get_user_id(authorization)
    rows = supabase.table("memories").select("*").eq("user_id", user_id).execute().data
    rows.sort(key=lambda r: str(r.get("created_at", "")), reverse=True)
    return [{"id": str(r["id"]), "content": r["content"]} for r in rows]


@router.delete("/memories/{memory_id}")
def delete_memory(memory_id: str, authorization: str = Header("")):
    user_id = get_user_id(authorization)
    query = supabase.table("memories").delete().eq("user_id", user_id)
    if memory_id != "all":
        query = query.eq("id", memory_id)
    query.execute()
    return {"ok": True}
