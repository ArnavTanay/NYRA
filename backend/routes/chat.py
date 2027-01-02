import time
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException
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
    save: bool = True

def get_user_id(authorization: str) -> str:
    token = authorization.removeprefix("Bearer ").strip()
    try:
        return supabase.auth.get_user(token).user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

@router.post("/chat")
async def chat(request: ConversationRequest, background: BackgroundTasks, authorization: str = Header("")):
    user_id = await asyncio.to_thread(get_user_id, authorization)
    messages = [{"role": m.role, "content": m.content} for m in request.messages]
    last_message = messages[-1]["content"]
    start = time.perf_counter()
    emotion, retrieved = await asyncio.gather(
        asyncio.to_thread(safe_emotion, last_message),
        asyncio.to_thread(safe_retrieve, user_id, last_message),
    )
    prepared = time.perf_counter()

    memory_text = "\n".join([f"Memory: {m['content']}" for m in retrieved])
    response = await asyncio.to_thread(get_response, messages, memory_text, emotion)
    print(f"timing: prepare={prepared - start:.2f}s reply={time.perf_counter() - prepared:.2f}s")

    greeting = last_message.strip().lower().strip("!.? ") in {"hi", "hey", "hello", "ok", "okay", "thanks", "lol"}
    if request.save and not greeting:
        background.add_task(remember, user_id, last_message, response)
    return {"response": response, "emotion": emotion, "memories": [m["content"] for m in retrieved]}


def safe_emotion(message: str) -> str:
    try:
        return classify_emotion(message)
    except Exception as e:
        print(f"Emotion detection failed: {e}")
        return "neutral"


def safe_retrieve(user_id: str, message: str) -> list:
    try:
        return retrieve_memories(user_id, get_embedding(message, is_query=True))
    except Exception as e:
        print(f"Memory retrieval failed: {e}")
        return []


def remember(user_id: str, message: str, response: str):
    chunk = f"User: {message} | NYRA: {response}"
    try:
        save_memory(user_id, chunk, get_embedding(chunk))
    except Exception as e:
        print(f"Error saving memory: {e}")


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
