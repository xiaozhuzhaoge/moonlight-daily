import aiosqlite
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "moonlight.db"


async def init_db():
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("PRAGMA foreign_keys = ON")

        # 阶段表（时段）
        await db.execute("""
            CREATE TABLE IF NOT EXISTS phases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                color TEXT DEFAULT '#8b5cf6',
                is_active INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # 模板表（每日工作计划）
        await db.execute("""
            CREATE TABLE IF NOT EXISTS templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                phase_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                is_default INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (phase_id) REFERENCES phases(id) ON DELETE CASCADE
            )
        """)

        # 时间段表（模板内的时间段）
        await db.execute("""
            CREATE TABLE IF NOT EXISTS time_slots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                template_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                color TEXT DEFAULT '#6366f1',
                sort_order INTEGER DEFAULT 0,
                FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
            )
        """)

        # 任务表（模板内的任务）
        await db.execute("""
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                template_id INTEGER NOT NULL,
                time_slot_id INTEGER,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                sort_order INTEGER DEFAULT 0,
                FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE,
                FOREIGN KEY (time_slot_id) REFERENCES time_slots(id) ON DELETE CASCADE
            )
        """)

        # 每日日志表
        await db.execute("""
            CREATE TABLE IF NOT EXISTS daily_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                task_id INTEGER NOT NULL,
                completed INTEGER DEFAULT 0,
                is_overdue INTEGER DEFAULT 0,
                note TEXT DEFAULT '',
                completed_at DATETIME,
                FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS daily_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT UNIQUE NOT NULL,
                review TEXT NOT NULL,
                score INTEGER DEFAULT 0,
                completed INTEGER DEFAULT 0,
                total INTEGER DEFAULT 0,
                overdue INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS collect_cards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                character_name TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                image_url TEXT NOT NULL,
                rarity TEXT DEFAULT 'normal',
                collected_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Check if data exists
        cursor = await db.execute("SELECT COUNT(*) FROM phases")
        count = (await cursor.fetchone())[0]
        if count == 0:
            # 默认阶段
            await db.execute(
                "INSERT INTO phases (name, description, start_date, end_date, color) VALUES (?, ?, date('now'), date('now', '+30 days'), ?)",
                ("默认阶段", "日常作息", "#8b5cf6"),
            )
            phase_id = 1

            # 默认模板
            await db.execute(
                "INSERT INTO templates (phase_id, name, description, is_default) VALUES (?, ?, ?, 1)",
                (phase_id, "日常模板", "每天固定作息"),
            )
            template_id = 1

            # 时间段
            slots = [
                ("早晨", "06:00", "08:00", "#f59e0b"),
                ("上午", "08:00", "12:00", "#22c55e"),
                ("午休", "12:00", "14:00", "#06b6d4"),
                ("下午", "14:00", "18:00", "#3b82f6"),
                ("晚上", "18:00", "22:00", "#8b5cf6"),
            ]
            for i, (name, start, end, color) in enumerate(slots):
                await db.execute(
                    "INSERT INTO time_slots (template_id, name, start_time, end_time, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
                    (template_id, name, start, end, color, i),
                )

            # 默认任务
            tasks = [
                (1, "晨练", "30分钟运动"),
                (2, "核心工作", "专注深度工作"),
                (2, "学习阅读", "阅读30分钟"),
                (4, "项目开发", "代码编写"),
                (4, "复习总结", "回顾今日"),
                (5, "阅读", "睡前阅读"),
                (5, "日记", "记录今日"),
            ]
            for slot_id, title, desc in tasks:
                await db.execute(
                    "INSERT INTO tasks (template_id, time_slot_id, title, description) VALUES (?, ?, ?, ?)",
                    (template_id, slot_id, title, desc),
                )
            await db.commit()
