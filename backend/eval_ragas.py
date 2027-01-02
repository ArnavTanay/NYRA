"""RAGAS baseline for NYRA. Put this file in backend/.

python eval_ragas.py collect   # app venv: seeds a TEST user, asks the questions
python eval_ragas.py score     # eval venv: pip install ragas==0.4.4 openai python-dotenv

.env needs the app's keys plus EVAL_USER_ID (an empty test account, NOT yours).
"""
import asyncio, json, os, sys, time
from dotenv import load_dotenv

load_dotenv()
RUNS = "eval_runs.json"
PAUSE = 5  # seconds between calls, for free-tier rate limits

# (fact, question, reference)
CASES = [
    ("My favourite colour is navy blue.", "What's my favourite colour?", "The user's favourite colour is navy blue."),
    ("I am pursuing B.Tech in Computer Science with AI & ML.", "What am I studying?", "The user is studying B.Tech in Computer Science with AI & ML."),
    ("My college is Haridwar University.", "Which university do I attend?", "The user attends Haridwar University."),
    ("I have a project called DayForge, a productivity application.", "What is DayForge?", "DayForge is the user's productivity application."),
    ("I prefer working late at night rather than early mornings.", "When do I prefer working?", "The user prefers working late at night."),
    ("My dog's name is Bruno, and he is three years old.", "How old is my dog?", "The user's dog is three years old."),
    ("I want to become an AI/ML engineer.", "What's my career goal?", "The user's career goal is to become an AI/ML engineer."),
    ("I visited Jaipur last December for a college trip.", "Which city did I visit for my college trip?", "The user visited Jaipur for a college trip."),
    ("My favourite programming language is Python.", "Which programming language do I prefer?", "The user prefers Python."),
    (None, "What's my sister's name?", None),
]


def collect():
    from routes.chat import remember, safe_emotion
    from services.embedding_service import get_embedding
    from services.groq_services import get_response
    from services.memory_service import retrieve_memories, supabase

    user = os.environ["EVAL_USER_ID"]
    count = lambda: len(supabase.table("memories").select("id").eq("user_id", user).execute().data)

    def ask(text):  # same steps as /chat; returns reply and retrieved memories
        found = retrieve_memories(user, get_embedding(text, is_query=True))
        context = "\n".join(f"Memory: {m['content']}" for m in found)
        reply = get_response([{"role": "user", "content": text}], context, safe_emotion(text))
        time.sleep(PAUSE)
        return reply, [m["content"] for m in found]

    if count():
        sys.exit("Test user already has memories. Delete them or use a new user.")
    facts = [c[0] for c in CASES if c[0]]
    for fact in facts:  # stored exactly as production stores it
        reply, _ = ask(fact)
        remember(user, fact, reply)
    if count() != len(facts):
        sys.exit(f"Seeding failed: {count()}/{len(facts)} rows saved.")

    rows = []
    for fact, question, reference in CASES:
        reply, contexts = ask(question)  # questions are never saved
        if not contexts:
            sys.exit(f"Empty retrieval for {question!r}. That's a bug, not a score.")
        rank = next((i for i, c in enumerate(contexts, 1) if fact and c.startswith(f"User: {fact} |")), None)
        rows.append({"question": question, "reference": reference, "response": reply,
                     "contexts": contexts, "gold_rank": rank})
    with open(RUNS, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, ensure_ascii=False)
    print(f"Saved {RUNS}")


async def score():
    from openai import AsyncOpenAI
    from ragas.llms import llm_factory
    from ragas.metrics.collections import ContextPrecisionWithReference, ContextRecall, Faithfulness

    client = AsyncOpenAI(api_key=os.environ["GROQ_API_KEY"], base_url="https://api.groq.com/openai/v1")
    judge = os.getenv("JUDGE_MODEL", "openai/gpt-oss-20b")
    out = f"eval_scores_{judge.split('/')[-1]}.json"  # one file per judge
    llm = llm_factory(judge, client=client,
                      temperature=0, max_tokens=4096)
    recall, precision, faith = ContextRecall(llm=llm), ContextPrecisionWithReference(llm=llm), Faithfulness(llm=llm)

    with open(RUNS, encoding="utf-8") as f:
        rows = json.load(f)
    done = {}
    if os.path.exists(out):
        with open(out, encoding="utf-8") as f:
            done = {r["question"]: r for r in json.load(f) if "faithfulness" in r}
    for row in rows:
        if row["reference"] is None:
            continue  # unanswerable case: judged by hand
        old = done.get(row["question"])
        if old and old["response"] == row["response"] and old["contexts"] == row["contexts"]:
            row.update(old)  # already scored: no API calls
            continue
        q, ctx, ref = row["question"], row["contexts"], row["reference"]
        for name, call in (
            ("recall", lambda: recall.ascore(user_input=q, retrieved_contexts=ctx, reference=ref)),
            ("precision", lambda: precision.ascore(user_input=q, reference=ref, retrieved_contexts=ctx)),
            ("faithfulness", lambda: faith.ascore(user_input=q, response=row["response"], retrieved_contexts=ctx)),
        ):
            row[name] = (await call()).value
            await asyncio.sleep(PAUSE)
        print(f"{q:45} rank={row['gold_rank']} R={row['recall']:.2f} P={row['precision']:.2f} F={row['faithfulness']:.2f}")
        with open(out, "w", encoding="utf-8") as f:  # save after every case
            json.dump(rows, f, indent=2, ensure_ascii=False)

    print(f"\njudge: {judge}")
    for r in rows:
        if r["reference"]:
            print(f"{r['question']:45} R={r['recall']:.2f} P={r['precision']:.2f} F={r['faithfulness']:.2f}")
    scored = [r for r in rows if r["reference"]]
    for name in ("recall", "precision", "faithfulness"):
        print(f"mean {name}: {sum(r[name] for r in scored) / len(scored):.3f}")
    print(f"gold in top 5: {sum(r['gold_rank'] is not None for r in scored)}/{len(scored)}")
    for r in rows:
        if r["reference"] is None:
            print(f"\nHALLUCINATION CHECK (pass/fail by eye): {r['response']}")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    if sys.argv[1:] == ["collect"]:
        collect()
    elif sys.argv[1:] == ["score"]:
        asyncio.run(score())
    else:
        sys.exit(__doc__)
