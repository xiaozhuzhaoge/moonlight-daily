import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import date, datetime, timedelta
import aiosqlite
import httpx
import json
import uuid

from app.database import init_db, DB_PATH


# AI Config (from sunseed project)
VOLC_API_KEY = os.getenv("VOLC_API_KEY", "")
VOLC_BASE_URL = "https://ark.cn-beijing.volces.com/api/plan/v3"
VOLC_CHAT_MODEL = "doubao-pro-32k"


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="Moonlight Daily", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Schemas ──

class PhaseCreate(BaseModel):
    name: str
    description: str = ""
    start_date: str
    end_date: str
    color: str = "#8b5cf6"

class TemplateCreate(BaseModel):
    name: str
    description: str = ""

class TimeSlotCreate(BaseModel):
    name: str
    start_time: str
    end_time: str
    color: str = "#6366f1"

class TaskCreate(BaseModel):
    title: str
    description: str = ""
    time_slot_id: int | None = None


# ── Phase API ──

@app.get("/api/phases")
async def list_phases():
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM phases ORDER BY start_date DESC")
        phases = [dict(r) for r in await cursor.fetchall()]
        # Add task count and completion stats for each phase
        for phase in phases:
            cursor = await db.execute(
                "SELECT COUNT(*) as total FROM tasks t JOIN templates tpl ON t.template_id = tpl.id WHERE tpl.phase_id = ?",
                (phase["id"],),
            )
            phase["task_count"] = (await cursor.fetchone())["total"]
        return phases


@app.post("/api/phases")
async def create_phase(data: PhaseCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        cursor = await db.execute(
            "INSERT INTO phases (name, description, start_date, end_date, color) VALUES (?, ?, ?, ?, ?)",
            (data.name, data.description, data.start_date, data.end_date, data.color),
        )
        await db.commit()
        return {"id": cursor.lastrowid}


@app.get("/api/phases/{phase_id}")
async def get_phase(phase_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM phases WHERE id = ?", (phase_id,))
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Phase not found")
        return dict(row)


@app.put("/api/phases/{phase_id}")
async def update_phase(phase_id: int, data: PhaseCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute(
            "UPDATE phases SET name=?, description=?, start_date=?, end_date=?, color=? WHERE id=?",
            (data.name, data.description, data.start_date, data.end_date, data.color, phase_id),
        )
        await db.commit()
    return {"ok": True}


@app.delete("/api/phases/{phase_id}")
async def delete_phase(phase_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("DELETE FROM phases WHERE id = ?", (phase_id,))
        await db.commit()
    return {"ok": True}


@app.get("/api/phases/active")
async def get_active_phase():
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        today = date.today().isoformat()
        cursor = await db.execute(
            "SELECT * FROM phases WHERE start_date <= ? AND end_date >= ? AND is_active = 1 ORDER BY end_date DESC LIMIT 1",
            (today, today),
        )
        row = await cursor.fetchone()
        return dict(row) if row else None


# ── Template API ──

@app.get("/api/phases/{phase_id}/templates")
async def list_templates(phase_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM templates WHERE phase_id = ? ORDER BY is_default DESC, id",
            (phase_id,),
        )
        return [dict(r) for r in await cursor.fetchall()]


@app.post("/api/phases/{phase_id}/templates")
async def create_template(phase_id: int, data: TemplateCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        cursor = await db.execute(
            "INSERT INTO templates (phase_id, name, description) VALUES (?, ?, ?)",
            (phase_id, data.name, data.description),
        )
        await db.commit()
        return {"id": cursor.lastrowid}


@app.delete("/api/templates/{template_id}")
async def delete_template(template_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("DELETE FROM templates WHERE id = ?", (template_id,))
        await db.commit()
    return {"ok": True}


# ── Time Slot API ──

@app.get("/api/templates/{template_id}/slots")
async def list_slots(template_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM time_slots WHERE template_id = ? ORDER BY sort_order",
            (template_id,),
        )
        return [dict(r) for r in await cursor.fetchall()]


@app.post("/api/templates/{template_id}/slots")
async def create_slot(template_id: int, data: TimeSlotCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        cursor = await db.execute(
            "INSERT INTO time_slots (template_id, name, start_time, end_time, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
            (template_id, data.name, data.start_time, data.end_time, data.color, 999),
        )
        slot_id = cursor.lastrowid
        # Auto-sort by start_time
        cursor = await db.execute(
            "SELECT id FROM time_slots WHERE template_id = ? ORDER BY start_time",
            (template_id,),
        )
        for i, row in enumerate(await cursor.fetchall()):
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (i, row[0]))
        await db.commit()
        return {"id": slot_id}


@app.delete("/api/slots/{slot_id}")
async def delete_slot(slot_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("DELETE FROM time_slots WHERE id = ?", (slot_id,))
        await db.commit()
    return {"ok": True}


@app.post("/api/slots/{slot_id}/move-up")
async def move_slot_up(slot_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM time_slots WHERE id = ?", (slot_id,))
        slot = await cursor.fetchone()
        if not slot:
            raise HTTPException(status_code=404, detail="Slot not found")
        # Find the slot above
        cursor = await db.execute(
            "SELECT id, sort_order FROM time_slots WHERE template_id = ? AND sort_order < ? ORDER BY sort_order DESC LIMIT 1",
            (slot["template_id"], slot["sort_order"]),
        )
        above = await cursor.fetchone()
        if above:
            # Swap sort_order
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (above["sort_order"], slot_id))
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (slot["sort_order"], above["id"]))
            await db.commit()
    return {"ok": True}


@app.post("/api/slots/{slot_id}/move-down")
async def move_slot_down(slot_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM time_slots WHERE id = ?", (slot_id,))
        slot = await cursor.fetchone()
        if not slot:
            raise HTTPException(status_code=404, detail="Slot not found")
        cursor = await db.execute(
            "SELECT id, sort_order FROM time_slots WHERE template_id = ? AND sort_order > ? ORDER BY sort_order ASC LIMIT 1",
            (slot["template_id"], slot["sort_order"]),
        )
        below = await cursor.fetchone()
        if below:
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (below["sort_order"], slot_id))
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (slot["sort_order"], below["id"]))
            await db.commit()
    return {"ok": True}


# ── Task API ──

@app.get("/api/templates/{template_id}/tasks")
async def list_tasks(template_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """SELECT t.*, ts.name as slot_name, ts.color as slot_color, ts.start_time, ts.end_time
               FROM tasks t
               LEFT JOIN time_slots ts ON t.time_slot_id = ts.id
               WHERE t.template_id = ?
               ORDER BY ts.sort_order, t.sort_order""",
            (template_id,),
        )
        return [dict(r) for r in await cursor.fetchall()]


@app.post("/api/templates/{template_id}/tasks")
async def create_task(template_id: int, data: TaskCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        cursor = await db.execute(
            "INSERT INTO tasks (template_id, time_slot_id, title, description) VALUES (?, ?, ?, ?)",
            (template_id, data.time_slot_id, data.title, data.description),
        )
        await db.commit()
        return {"id": cursor.lastrowid}


@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        await db.commit()
    return {"ok": True}


@app.put("/api/tasks/{task_id}/title")
async def update_task_title(task_id: int, data: dict):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("UPDATE tasks SET title = ? WHERE id = ?", (data.get("title", ""), task_id))
        await db.commit()
    return {"ok": True}


@app.put("/api/tasks/{task_id}/slot")
async def update_task_slot(task_id: int, data: dict):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        slot_id = data.get("time_slot_id")
        await db.execute("UPDATE tasks SET time_slot_id = ? WHERE id = ?", (slot_id, task_id))
        await db.commit()
    return {"ok": True}


@app.put("/api/slots/{slot_id}")
async def update_slot(slot_id: int, data: TimeSlotCreate):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute(
            "UPDATE time_slots SET name=?, start_time=?, end_time=?, color=? WHERE id=?",
            (data.name, data.start_time, data.end_time, data.color, slot_id),
        )
        # Auto-sort by start_time
        cursor = await db.execute(
            "SELECT id FROM time_slots WHERE template_id = (SELECT template_id FROM time_slots WHERE id = ?) ORDER BY start_time",
            (slot_id,),
        )
        for i, row in enumerate(await cursor.fetchall()):
            await db.execute("UPDATE time_slots SET sort_order = ? WHERE id = ?", (i, row[0]))
        await db.commit()
    return {"ok": True}


# ── Daily Log API ──

@app.get("/api/daily/{date_str}")
async def get_daily_log(date_str: str):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row

        # Find the active phase for this date
        cursor = await db.execute(
            "SELECT id FROM phases WHERE start_date <= ? AND end_date >= ? LIMIT 1",
            (date_str, date_str),
        )
        phase_row = await cursor.fetchone()
        if not phase_row:
            return {"date": date_str, "phase": None, "slots": [], "tasks": []}

        phase_id = phase_row["id"]

        # Get default template for this phase
        cursor = await db.execute(
            "SELECT id FROM templates WHERE phase_id = ? AND is_default = 1 LIMIT 1",
            (phase_id,),
        )
        tpl_row = await cursor.fetchone()
        if not tpl_row:
            # Get first template
            cursor = await db.execute(
                "SELECT id FROM templates WHERE phase_id = ? LIMIT 1",
                (phase_id,),
            )
            tpl_row = await cursor.fetchone()
        if not tpl_row:
            return {"date": date_str, "phase_id": phase_id, "slots": [], "tasks": []}

        template_id = tpl_row["id"]

        # Get time slots
        cursor = await db.execute(
            "SELECT * FROM time_slots WHERE template_id = ? ORDER BY sort_order",
            (template_id,),
        )
        slots = [dict(r) for r in await cursor.fetchall()]

        # Get tasks with log status
        cursor = await db.execute(
            """SELECT t.*, ts.name as slot_name, ts.color as slot_color, ts.start_time, ts.end_time,
                      dl.completed, dl.note, dl.id as log_id
               FROM tasks t
               LEFT JOIN time_slots ts ON t.time_slot_id = ts.id
               LEFT JOIN daily_logs dl ON dl.task_id = t.id AND dl.date = ?
               WHERE t.template_id = ?
               ORDER BY ts.sort_order, t.sort_order""",
            (date_str, template_id),
        )
        tasks = [dict(r) for r in await cursor.fetchall()]

        # Get phase info
        cursor = await db.execute("SELECT * FROM phases WHERE id = ?", (phase_id,))
        phase = dict(await cursor.fetchone())

        # Detect overdue tasks
        now = datetime.now()
        current_time = now.strftime("%H:%M")
        today_date = now.date().isoformat()

        for task in tasks:
            task["is_overdue"] = False
            if task.get("end_time") and not task.get("completed"):
                # Task is not completed and its slot has an end time
                if current_time > task["end_time"] and date_str <= today_date:
                    task["is_overdue"] = True

        return {"date": date_str, "phase": phase, "slots": slots, "tasks": tasks}


@app.post("/api/daily/{date_str}/tasks/{task_id}/toggle")
async def toggle_task(date_str: str, task_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        # First clean up any duplicates for THIS task only
        await db.execute(
            "DELETE FROM daily_logs WHERE task_id = ? AND date = ? AND id NOT IN (SELECT MAX(id) FROM daily_logs WHERE date = ? AND task_id = ? GROUP BY date, task_id)",
            (task_id, date_str, date_str, task_id),
        )
        cursor = await db.execute(
            "SELECT id, completed FROM daily_logs WHERE date = ? AND task_id = ?",
            (date_str, task_id),
        )
        row = await cursor.fetchone()
        if row:
            new_val = 0 if row["completed"] else 1
            await db.execute(
                "UPDATE daily_logs SET completed = ?, completed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = ?",
                (new_val, new_val, row["id"]),
            )
        else:
            await db.execute(
                "INSERT INTO daily_logs (date, task_id, completed, completed_at) VALUES (?, ?, 1, CURRENT_TIMESTAMP)",
                (date_str, task_id),
            )
        await db.commit()
    return {"ok": True}


@app.post("/api/daily/{date_str}/tasks/{task_id}/toggle-batch")
async def toggle_task_batch(date_str: str, task_id: int):
    """Toggle task + return daily data + stats in one request"""
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        # 1. Toggle - clean up duplicates for THIS task only
        await db.execute(
            "DELETE FROM daily_logs WHERE task_id = ? AND date = ? AND id NOT IN (SELECT MAX(id) FROM daily_logs WHERE date = ? AND task_id = ? GROUP BY date, task_id)",
            (task_id, date_str, date_str, task_id),
        )
        cursor = await db.execute(
            "SELECT id, completed FROM daily_logs WHERE date = ? AND task_id = ?",
            (date_str, task_id),
        )
        row = await cursor.fetchone()
        if row:
            new_val = 0 if row["completed"] else 1
            await db.execute(
                "UPDATE daily_logs SET completed = ?, completed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = ?",
                (new_val, new_val, row["id"]),
            )
        else:
            await db.execute(
                "INSERT INTO daily_logs (date, task_id, completed, completed_at) VALUES (?, ?, 1, CURRENT_TIMESTAMP)",
                (date_str, task_id),
            )
        await db.commit()

        # 2. Get daily data
        cursor = await db.execute("SELECT id FROM phases WHERE start_date <= ? AND end_date >= ? LIMIT 1", (date_str, date_str))
        phase_row = await cursor.fetchone()
        daily_result = {"date": date_str, "phase": None, "slots": [], "tasks": []}
        if phase_row:
            phase_id = phase_row["id"]
            cursor = await db.execute("SELECT id FROM templates WHERE phase_id = ? AND is_default = 1 LIMIT 1", (phase_id,))
            tpl_row = await cursor.fetchone()
            if not tpl_row:
                cursor = await db.execute("SELECT id FROM templates WHERE phase_id = ? LIMIT 1", (phase_id,))
                tpl_row = await cursor.fetchone()
            if tpl_row:
                template_id = tpl_row["id"]
                cursor = await db.execute("SELECT * FROM time_slots WHERE template_id = ? ORDER BY sort_order", (template_id,))
                daily_result["slots"] = [dict(r) for r in await cursor.fetchall()]
                cursor = await db.execute(
                    """SELECT t.*, ts.name as slot_name, ts.color as slot_color, ts.start_time, ts.end_time,
                              dl.completed, dl.is_overdue, dl.note, dl.id as log_id
                       FROM tasks t LEFT JOIN time_slots ts ON t.time_slot_id = ts.id
                       LEFT JOIN daily_logs dl ON dl.task_id = t.id AND dl.date = ?
                       WHERE t.template_id = ? ORDER BY ts.sort_order, t.sort_order""",
                    (date_str, template_id),
                )
                daily_result["tasks"] = [dict(r) for r in await cursor.fetchall()]
            cursor = await db.execute("SELECT * FROM phases WHERE id = ?", (phase_id,))
            daily_result["phase"] = dict(await cursor.fetchone())

        # 3. Get stats
        # Count actual tasks, not log entries
        cursor = await db.execute("SELECT COUNT(*) as cnt FROM tasks")
        total_tasks = (await cursor.fetchone())["cnt"]

        # today_done = completed logs, today_total = actual tasks in template
        cursor = await db.execute(
            "SELECT COUNT(*) as done FROM daily_logs WHERE date = ? AND completed = 1",
            (date_str,),
        )
        today_done = (await cursor.fetchone())["done"] or 0
        today_total = total_tasks

        streak = 0
        from datetime import date as date_type
        check_date = date_type.fromisoformat(date_str)
        for _ in range(365):
            cursor = await db.execute("SELECT COUNT(*) as total, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as done FROM daily_logs WHERE date = ?", (check_date.isoformat(),))
            r = await cursor.fetchone()
            if r["total"] and r["done"] and r["done"] == r["total"]:
                streak += 1
                check_date = check_date.fromordinal(check_date.toordinal() - 1)
            else:
                break

        cursor = await db.execute("SELECT COUNT(*) as cnt FROM phases")
        phases_count = (await cursor.fetchone())["cnt"]

        stats = {"total_tasks": total_tasks, "today_done": today_done, "today_total": today_total, "streak": streak, "phases_count": phases_count}

    return {"daily": daily_result, "stats": stats}


@app.post("/api/daily/{date_str}/tasks/{task_id}/note")
async def update_task_note(date_str: str, task_id: int, data: dict):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT id FROM daily_logs WHERE date = ? AND task_id = ?",
            (date_str, task_id),
        )
        row = await cursor.fetchone()
        if row:
            await db.execute("UPDATE daily_logs SET note = ? WHERE id = ?", (data.get("note", ""), row["id"]))
        else:
            await db.execute(
                "INSERT INTO daily_logs (date, task_id, note) VALUES (?, ?, ?)",
                (date_str, task_id, data.get("note", "")),
            )
        await db.commit()
    return {"ok": True}


@app.post("/api/daily/{date_str}/tasks/{task_id}/overdue")
async def toggle_overdue(date_str: str, task_id: int):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT id, is_overdue FROM daily_logs WHERE date = ? AND task_id = ?",
            (date_str, task_id),
        )
        row = await cursor.fetchone()
        if row:
            new_val = 0 if row["is_overdue"] else 1
            await db.execute("UPDATE daily_logs SET is_overdue = ? WHERE id = ?", (new_val, row["id"]))
        else:
            await db.execute(
                "INSERT INTO daily_logs (date, task_id, is_overdue) VALUES (?, ?, 1)",
                (date_str, task_id),
            )
        await db.commit()
    return {"ok": True}


# ── Stats API ──

@app.get("/api/stats")
async def get_stats():
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row

        cursor = await db.execute("SELECT COUNT(*) as cnt FROM tasks")
        total_tasks = (await cursor.fetchone())["cnt"]

        today = date.today().isoformat()
        cursor = await db.execute(
            "SELECT COUNT(*) as done FROM daily_logs WHERE date = ? AND completed = 1",
            (today,),
        )
        today_done = (await cursor.fetchone())["done"] or 0
        today_total = total_tasks

        # Streak
        streak = 0
        check_date = date.today()
        for _ in range(365):
            cursor = await db.execute(
                "SELECT COUNT(*) as total, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as done FROM daily_logs WHERE date = ?",
                (check_date.isoformat(),),
            )
            row = await cursor.fetchone()
            if row["total"] and row["done"] and row["done"] == row["total"]:
                streak += 1
                check_date = check_date.fromordinal(check_date.toordinal() - 1)
            else:
                break

        # Phases count
        cursor = await db.execute("SELECT COUNT(*) as cnt FROM phases")
        phases_count = (await cursor.fetchone())["cnt"]

        return {
            "total_tasks": total_tasks,
            "today_done": today_done,
            "today_total": today_total,
            "streak": streak,
            "phases_count": phases_count,
        }


# ── AI Daily Review ──

@app.get("/api/daily/{date_str}/review")
async def get_daily_review(date_str: str):
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row

        # Check if review already exists
        cursor = await db.execute("SELECT * FROM daily_reviews WHERE date = ?", (date_str,))
        existing = await cursor.fetchone()
        if existing:
            return dict(existing)

        # Get tasks with status
        cursor = await db.execute(
            """SELECT t.title, ts.name as slot_name, ts.start_time, ts.end_time,
                      COALESCE(dl.completed, 0) as completed, dl.note
               FROM tasks t
               LEFT JOIN time_slots ts ON t.time_slot_id = ts.id
               LEFT JOIN daily_logs dl ON dl.task_id = t.id AND dl.date = ?
               WHERE t.template_id = (SELECT id FROM templates WHERE is_default = 1 LIMIT 1)
               ORDER BY ts.sort_order, t.sort_order""",
            (date_str,),
        )
        tasks = [dict(r) for r in await cursor.fetchall()]

        if not tasks:
            result = {"date": date_str, "review": "今天没有任务安排，好好休息吧！", "score": 0, "completed": 0, "total": 0, "overdue": 0}
            await db.execute(
                "INSERT OR REPLACE INTO daily_reviews (date, review, score, completed, total, overdue) VALUES (?, ?, ?, ?, ?, ?)",
                (date_str, result["review"], 0, 0, 0, 0),
            )
            await db.commit()
            return result

        completed = sum(1 for t in tasks if t["completed"])
        total = len(tasks)
        overdue = sum(1 for t in tasks if t.get("is_overdue"))
        rate = round(completed / total * 100) if total else 0

        # Build task summary for AI
        task_summary = []
        for t in tasks:
            status = "✅已完成" if t["completed"] else ("⏰已延期" if t.get("is_overdue") else "⬜未完成")
            slot = f'{t["slot_name"] or "未分组"}({t["start_time"] or "?"}-{t["end_time"] or "?"})' if t["slot_name"] else "未分组"
            task_summary.append(f"{status} [{slot}] {t['title']}" + (f" 备注:{t['note']}" if t.get("note") else ""))

        prompt = f"""你是一位温和鼓励型的日程管理助手。请根据以下今日任务完成情况，写一段简短的每日评语（50-80字）。

今日日期：{date_str}
完成率：{rate}%（{completed}/{total}）
延期任务：{overdue}个

任务详情：
{chr(10).join(task_summary)}

要求：
1. 语气温暖鼓励，像妈妈对孩子说话
2. 如果完成率高，要表扬
3. 如果有延期任务，温和提醒
4. 如果全部完成，要特别表扬
5. 最后给一个明天的小建议
6. 只输出评语，不要其他内容"""

        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{VOLC_BASE_URL}/chat/completions",
                    json={
                        "model": VOLC_CHAT_MODEL,
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.7,
                        "max_tokens": 200,
                    },
                    headers={
                        "Authorization": f"Bearer {VOLC_API_KEY}",
                        "Content-Type": "application/json",
                    },
                )
                data = resp.json()
                review = data["choices"][0]["message"]["content"].strip()
        except Exception as e:
            if rate >= 90:
                review = f"太棒了！今天完成了{completed}/{total}个任务，完成率{rate}%！继续保持这个节奏，明天也一定可以做到！💪"
            elif rate >= 70:
                review = f"今天表现不错，完成了{completed}/{total}个任务，完成率{rate}%。"
                if overdue:
                    review += f"有{overdue}个任务延期了，明天可以提前安排哦～"
                else:
                    review += "继续加油！"
            elif rate >= 50:
                review = f"今天完成了{completed}/{total}个任务，完成率{rate}%。"
                if overdue:
                    review += f"有{overdue}个任务延期了。"
                review += "明天试着先做最重要的任务吧！"
            else:
                review = f"今天完成了{completed}/{total}个任务，完成率{rate}%。没关系，每天都是新的开始，明天一起努力！"

        # Save to database
        await db.execute(
            "INSERT OR REPLACE INTO daily_reviews (date, review, score, completed, total, overdue) VALUES (?, ?, ?, ?, ?, ?)",
            (date_str, review, rate, completed, total, overdue),
        )
        await db.commit()

        return {"date": date_str, "review": review, "score": rate, "completed": completed, "total": total, "overdue": overdue}


# ── ScoreKeeper Integration ──

SCOREKEEPER_URL = "http://localhost:8001"

@app.post("/api/integration/scorekeeper")
async def check_and_score():
    """Check if today's tasks are 100% completed, if so add score to ScoreKeeper.
    Only allows one claim per day."""
    from datetime import date as date_type
    today = date_type.today().isoformat()

    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row

        # Check if already claimed today
        cursor = await db.execute(
            "SELECT id FROM daily_logs WHERE date = ? AND source = 'moonlight-daily'",
            (today,),
        )
        if await cursor.fetchone():
            return {"ok": False, "message": "今天已经领取过积分了，明天再来！"}

        # Get default template tasks
        cursor = await db.execute(
            """SELECT COUNT(*) as total FROM tasks
               WHERE template_id = (SELECT id FROM templates WHERE is_default = 1 LIMIT 1)"""
        )
        total = (await cursor.fetchone())["total"]

        if total == 0:
            return {"ok": False, "message": "无任务"}

        # Check completed count
        cursor = await db.execute(
            "SELECT COUNT(*) as done FROM daily_logs WHERE date = ? AND completed = 1",
            (today,),
        )
        done = (await cursor.fetchone())["done"] or 0

        if done < total:
            return {"ok": False, "message": f"未完成 ({done}/{total})", "done": done, "total": total}

        # 100% completed! Call ScoreKeeper
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    f"{SCOREKEEPER_URL}/api/external/score",
                    json={
                        "source": "moonlight-daily",
                        "points": 8,
                        "description": f"今日任务100%完成 ({done}/{total})",
                    },
                )
                result = resp.json()
                if result.get("ok"):
                    # Record that we claimed today's score
                    await db.execute(
                        "INSERT INTO daily_logs (date, task_id, completed, source, note) VALUES (?, 0, 1, ?, ?)",
                        (today, "moonlight-daily", f"领取积分+8"),
                    )
                    await db.commit()
                    return {"ok": True, "message": f"🎉 今日任务全部完成！已奖励8分", "score_result": result}
                else:
                    return {"ok": False, "message": result.get("message", "加分失败")}
        except Exception as e:
            return {"ok": False, "message": f"连接加分器失败: {str(e)}"}


@app.get("/api/scorekeeper/score")
async def get_scorekeeper_score():
    """Proxy to get score from ScoreKeeper"""
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            resp = await client.get(f"{SCOREKEEPER_URL}/api/config")
            data = resp.json()
            return {"score": data.get("current_total", 0)}
    except Exception:
        return {"score": 0}


# ── Card Collection System ──

VOLC_API_KEY = os.getenv("VOLC_API_KEY", "")
VOLC_BASE_URL = "https://ark.cn-beijing.volces.com/api/plan/v3"
VOLC_IMAGE_MODEL = "doubao-seedream-5.0-lite"

CARD_NAMES = [
    "星辰守护者·月华", "梦境编织者·星语", "时光收藏家·流年", "彩虹使者·虹霓",
    "花语精灵·花影", "星光画师·星绘", "雨滴歌者·雨音", "月光旅人·月影",
    "星辰猎手·星芒", "月影舞者·月舞", "花之使者·花语", "星光守护·星守",
    "云中漫步·云游", "星辰之子·星辰", "月光精灵·月灵", "花语仙子·花仙",
    "星光天使·星翼", "云朵精灵·云梦", "星辰梦想·星愿", "月光花园·月园",
    "梦境画师·梦画", "时光守护·时守", "花影舞者·花舞", "星辰之光·星光",
    "月之精灵·月精灵", "花语之心·花心", "星光之路·星途", "梦境之门·梦门",
]

CARD_TITLES = [
    "月光下的誓言", "星辰指引之路", "花语的秘密", "时光的馈赠",
    "梦境的守护者", "彩虹的约定", "星光的祝福", "花影的舞步",
    "月光的呢喃", "星辰的守望", "花语的诗篇", "时光的印记",
    "梦境的织者", "彩虹的桥梁", "星光的指引", "花影的低语",
    "月光的旋律", "星辰的诺言", "花语的传说", "时光的回响",
    "梦境的画笔", "星光的诗篇", "花影的旋律", "月光的篇章",
]

CARD_STORIES = [
    "在月光洒落的古老森林中，她轻声吟唱着失传的歌谣，星光为她编织了一件闪耀的斗篷",
    "当最后一颗星辰坠落时，她伸出双手接住了光芒，从此成为了夜空的守护者",
    "在花海深处，她发现了一本能读懂花语的魔法书，每一页都绽放着不同的花朵",
    "时光流转，她在古老的钟楼里收集着每一段珍贵的记忆，将它们封存在水晶球中",
    "梦境与现实交织的地方，她用画笔描绘着每一个孩子的梦想，让它们成真",
    "当彩虹横跨天际时，她站在桥的一端，等待着与另一个世界的自己相遇",
    "星辰陨落的那一夜，她许下了一个愿望，从此每晚都有星光为她照亮前路",
    "在月光花园里，她培育着会发光的花朵，每一朵都承载着一个未实现的愿望",
    "她漫步在云端，脚下是翻涌的云海，手中握着一根能编织梦境的银针",
    "当雨滴落在她的琴弦上，每一个音符都化作了一只蝴蝶，飞向远方",
    "在星辰与月光交汇的地方，她找到了通往另一个世界的门扉",
    "花语精灵在花丛中起舞，她的每一个动作都让花朵绽放得更加灿烂",
    "时光守护者站在古老的沙漏旁，守护着世间每一段珍贵的时光",
    "月光旅人穿越时空的隧道，在不同的时代留下了自己的足迹",
    "星光画师用星辰作画，每一幅画都讲述着一个关于勇气的故事",
    "花影舞者在月光下翩翩起舞，她的影子化作了一片花海",
]

CARD_RARITIES = [
    ("common", "普通", 0.5),
    ("rare", "稀有", 0.3),
    ("epic", "史诗", 0.15),
    ("legend", "传说", 0.05),
]

@app.post("/api/cards/pull")
async def pull_card():
    """Pull a random card (only if today's tasks are 100% completed)"""
    from datetime import date as date_type
    import random

    today = date_type.today().isoformat()

    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row

        # Daily limit check
        cursor = await db.execute(
            "SELECT id FROM collect_cards WHERE date(collected_at) = ?",
            (today,),
        )
        if await cursor.fetchone():
            return {"ok": False, "message": "今天已经抽过卡了，明天再来！"}

        # Check completion
        cursor = await db.execute(
            "SELECT COUNT(*) as total FROM tasks WHERE template_id = (SELECT id FROM templates WHERE is_default = 1 LIMIT 1)"
        )
        total = (await cursor.fetchone())["total"]
        cursor = await db.execute(
            "SELECT COUNT(*) as done FROM daily_logs WHERE date = ? AND completed = 1",
            (today,),
        )
        done = (await cursor.fetchone())["done"] or 0

        if total == 0 or done < total:
            return {"ok": False, "message": f"完成所有任务才能抽卡！({done}/{total})"}

        # Determine rarity
        roll = random.random()
        rarity = "common"
        for r_name, r_label, r_chance in CARD_RARITIES:
            if roll < r_chance:
                rarity = r_name
                break

        # Generate card
        character_name = random.choice(CARD_NAMES)
        title = random.choice(CARD_TITLES)

        # Generate image using Volc Engine
        story = random.choice(CARD_STORIES)
        prompt = (
            f"masterpiece oil painting, beautiful female character illustration, "
            f"fantasy RPG game card art style, "
            f"{character_name}, elegant and mysterious female warrior/mage, "
            f"detailed flowing hair, ornate magical armor and robes, "
            f"epic fantasy landscape background with {title}, "
            f"dramatic cinematic lighting, volumetric god rays, "
            f"ancient ruins and mystical atmosphere, "
            f"golden hour sunset glow, ethereal mist, "
            f"concept art quality, professional digital painting, "
            f"8k ultra detailed, story-driven composition"
        )

        try:
            import httpx
            import io
            from PIL import Image as PILImage

            async with httpx.AsyncClient(timeout=120.0) as client:
                response = await client.post(
                    f"{VOLC_BASE_URL}/images/generations",
                    json={
                        "model": VOLC_IMAGE_MODEL,
                        "prompt": prompt,
                        "size": "1920x1920",
                        "n": 1,
                    },
                    headers={"Authorization": f"Bearer {VOLC_API_KEY}"},
                )
                response.raise_for_status()
                data = response.json()

            images = data.get("data", [])
            if images and "url" in images[0]:
                image_url = images[0]["url"]
                print(f"[CARD] Generated image URL: {image_url[:80]}")
                # Download and save
                async with httpx.AsyncClient(timeout=30.0) as dl:
                    resp = await dl.get(image_url)
                    resp.raise_for_status()
                    # Save to uploads
                    card_dir = Path(__file__).resolve().parent.parent.parent / "uploads" / "cards"
                    card_dir.mkdir(parents=True, exist_ok=True)
                    filename = f"card_{uuid.uuid4().hex[:8]}.png"
                    (card_dir / filename).write_bytes(resp.content)
                    image_url = f"/api/uploads/cards/{filename}"
                    print(f"[CARD] Saved to: {image_url}")
            else:
                print(f"[CARD] No image URL in response: {data}")
                image_url = "/api/uploads/cards/default.png"
        except Exception as e:
            print(f"[CARD] Image generation failed: {e}")
            image_url = "/api/uploads/cards/default.png"

        # Save card
        await db.execute(
            "INSERT INTO collect_cards (character_name, title, description, image_url, rarity) VALUES (?, ?, ?, ?, ?)",
            (character_name, title, story, image_url, rarity),
        )
        await db.commit()

        return {
            "ok": True,
            "card": {
                "character_name": character_name,
                "title": title,
                "image_url": image_url,
                "rarity": rarity,
                "rarity_label": next((r[1] for r in CARD_RARITIES if r[0] == rarity), "普通"),
            },
        }


@app.get("/api/cards")
async def list_cards():
    """Get all collected cards"""
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM collect_cards ORDER BY collected_at DESC")
        cards = [dict(row) for row in await cursor.fetchall()]
        return {"cards": cards, "total": len(cards)}


@app.get("/api/cards/today")
async def check_today_card():
    """Check if today's card has been pulled"""
    from datetime import date as date_type
    today = date_type.today().isoformat()

    async with aiosqlite.connect(str(DB_PATH)) as db:
        cursor = await db.execute(
            "SELECT id FROM collect_cards WHERE date(collected_at) = ?",
            (today,),
        )
        has_card = await cursor.fetchone() is not None
        return {"has_card": has_card}


# ── Serve Uploads (before SPA) ──

uploads_dir = Path(__file__).resolve().parent.parent.parent / "uploads"
if uploads_dir.exists():
    app.mount("/api/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")


# ── Serve Frontend ──

frontend_dist = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"

if frontend_dist.exists():
    from starlette.responses import FileResponse
    from starlette.exceptions import HTTPException as StarletteHTTPException

    class SPAStaticFiles(StaticFiles):
        async def get_response(self, path, scope):
            try:
                return await super().get_response(path, scope)
            except StarletteHTTPException:
                if scope["type"] == "http":
                    index = frontend_dist / "index.html"
                    if index.exists():
                        return FileResponse(str(index))
                raise

    app.mount("/", SPAStaticFiles(directory=str(frontend_dist), html=True), name="frontend")
